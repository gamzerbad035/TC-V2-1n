import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/server";
import {
  paymentSettings,
  provider,
  findPaystackCustomer,
} from "@/lib/cooperative-wallet";
export class ReceivingAccountError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ReceivingAccountError";
  }
}
export const keyFingerprint = (key: string) =>
  createHash("sha256").update(key).digest("hex");
export const accountProfile = z.object({
  first_name: z.string().trim().min(2).max(80),
  last_name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(254),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9]{10,15}$/),
  consent: z.literal(true),
});
export const publicAccount = (a: any) =>
  a?.status === "active"
    ? {
        account_number: a.account_number,
        account_name: a.account_name,
        bank_name: a.bank_name,
        mode: a.mode,
      }
    : null;
/** Only expose bank details bound to this tenant's enabled merchant and mode. */
export async function currentReceivingAccount(org: string) {
  const db = createAdminClient();
  const { data: settings, error } = await db.from("paystack_settings")
    .select("is_enabled,secret_key").eq("organization_id", org).maybeSingle();
  if (error) throw Error("Payment status unavailable");
  if (!settings?.is_enabled || !settings.secret_key)
    return { account: null, setup: "waiting_gateway", mode: null };
  const mode = settings.secret_key.startsWith("sk_test_") ? "test" : "live";
  const row = await db.from("cooperative_receiving_accounts")
    .select("status,account_number,account_name,bank_name,mode,key_fingerprint,lease_until")
    .eq("organization_id", org).eq("mode", mode).maybeSingle();
  if (row.error) throw Error("Account status unavailable");
  const a = row.data;
  if (!a) return { account: null, setup: "not_started", mode };
  if (a.mode !== mode || a.key_fingerprint !== keyFingerprint(settings.secret_key))
    return { account: null, setup: "merchant_review", mode };
  const account = publicAccount(a);
  const setup = account ? "active" : Date.parse(a.lease_until || "") > Date.now() ? "pending" : "needs_review";
  return { account, setup, mode };
}

export async function generateReceivingAccount(
  org: string,
  input: z.infer<typeof accountProfile>,
  expectedMode?: string,
) {
  const db = createAdminClient(),
    settings = await paymentSettings(org),
    key = settings.secret_key;
  const mode = key.startsWith("sk_test_") ? "test" : "live",
    lease = randomUUID();
  if (expectedMode && mode !== expectedMode)
    throw new ReceivingAccountError("Paystack mode changed. Reload before authorising setup.");
  const { data: a, error } = await db.rpc(
    "claim_cooperative_receiving_account",
    { p_org: org, p_key: keyFingerprint(key), p_mode: mode, p_lease: lease },
  );
  if (error) {
    const reason = error.message;
    throw new ReceivingAccountError(
      reason === "Setup in progress" ? "Setup is already running. Wait three minutes and refresh before retrying."
      : reason === "Connection changed" ? "Paystack settings changed. Reload the Payment tab before trying again."
      : reason === "Merchant mismatch" || error.code === "23505"
        ? "Paystack ownership needs review. Contact Account support with your cooperative ID and payment mode. Never send keys."
        : "Could not check account availability. Refresh Payment settings and try again.",
    );
  }
  if (a.status === "active") return publicAccount(a);
  try {
    let customer = a.customer_code
      ? await provider("customer/" + encodeURIComponent(a.customer_code), key)
      : (await findPaystackCustomer(input.email, key)) ||
        (await provider("customer", key, {
          first_name: input.first_name,
          last_name: input.last_name,
          email: input.email,
          phone: input.phone,
          metadata: {
            trustcoop_cooperative_id: org,
            trustcoop_account_purpose: "cooperative_receiving",
          },
        }));
    if (!customer?.id || !customer.customer_code)
      throw new ReceivingAccountError(
        "The payment provider returned incomplete customer details. Retry account setup.",
      );
    const accounts = await provider(
      "dedicated_account?customer=" + encodeURIComponent(customer.id),
      key,
    );
    if (
      !Array.isArray(accounts) ||
      accounts.some((d) => d.customer?.customer_code !== customer.customer_code)
    )
      throw new ReceivingAccountError(
        "Receiving-account ownership could not be confirmed. Contact platform support.",
      );
    const bound = (value: any) =>
      value.metadata?.trustcoop_cooperative_id === org &&
      value.metadata?.trustcoop_account_purpose === "cooperative_receiving";
    if (!bound(customer)) {
      if (
        customer.metadata &&
        (typeof customer.metadata !== "object" ||
          Array.isArray(customer.metadata))
      )
        throw new ReceivingAccountError(
          "Payment customer ownership details are invalid. Contact platform support.",
        );
      const meta = customer.metadata || {};
      // A prior checkout can create a customer without receiving-account metadata.
      // Reuse only an otherwise unassigned customer for this exact contact; never
      // take over another member/cooperative or a previously assigned bank account.
      if (
        (meta.trustcoop_cooperative_id &&
          meta.trustcoop_cooperative_id !== org) ||
        (meta.organization_id && meta.organization_id !== org) ||
        meta.member_id ||
        meta.trustcoop_member_id ||
        (meta.trustcoop_account_purpose &&
          meta.trustcoop_account_purpose !== "cooperative_receiving") ||
        String(customer.email || "").toLowerCase() !==
          input.email.toLowerCase() ||
        accounts.length
      )
        throw new ReceivingAccountError(
          "This contact email is linked to another payment account. Platform support must reconcile its ownership before setup can continue.",
        );
      const checks = await Promise.all([
        db
          .from("members")
          .select("id")
          .eq("paystack_customer_code", customer.customer_code)
          .limit(1)
          .maybeSingle(),
        db
          .from("cooperative_receiving_accounts")
          .select("id")
          .eq("customer_code", customer.customer_code)
          .neq("organization_id", org)
          .limit(1)
          .maybeSingle(),
      ]);
      if (checks.some((r) => r.error || r.data))
        throw new ReceivingAccountError(
          "This payment customer is already linked or its ownership could not be checked. Contact platform support.",
        );
      const originalCode = customer.customer_code,
        originalId = String(customer.id);
      customer = await provider(
        "customer/" + encodeURIComponent(customer.customer_code),
        key,
        {
          metadata: {
            ...meta,
            trustcoop_cooperative_id: org,
            trustcoop_account_purpose: "cooperative_receiving",
          },
        },
        "PUT",
      );
      if (
        !bound(customer) ||
        customer.customer_code !== originalCode ||
        String(customer.id) !== originalId
      )
        throw new ReceivingAccountError(
          "Customer authorization could not be confirmed. Retry account setup.",
        );
    }
    const customerSaved = await db
      .from("cooperative_receiving_accounts")
      .update({
        customer_code: customer.customer_code,
        customer_id: String(customer.id),
      })
      .eq("id", a.id)
      .eq("lease_id", lease)
      .select("id")
      .single();
    if (customerSaved.error || !customerSaved.data)
      throw new ReceivingAccountError(
        "Could not save payment customer. Retry account setup.",
      );
    const matched = accounts.filter(
      (d) =>
        d.active &&
        d.currency === "NGN" &&
        d.customer?.customer_code === customer.customer_code,
    );
    if (matched.length > 1)
      throw new ReceivingAccountError(
        "More than one receiving account exists. Contact support to reconcile the account.",
      );
    const d =
      matched[0] ||
      (await provider("dedicated_account", key, {
        customer: customer.customer_code,
        first_name: input.first_name,
        last_name: input.last_name,
        phone: input.phone,
        ...(mode === "test" ? { preferred_bank: "test-bank" } : {}),
      }));
    if (
      !d.active ||
      !d.assigned ||
      d.currency !== "NGN" ||
      !/^\d{10}$/.test(d.account_number) ||
      !d.account_name ||
      !d.bank?.name ||
      d.customer?.customer_code !== customer.customer_code
    )
      throw new ReceivingAccountError(
        "Paystack has not returned a verified active NGN account. Complete its verification requirements and retry.",
      );
    const values = {
      provider_account_id: String(d.id),
      account_number: d.account_number,
      account_name: d.account_name,
      bank_name: d.bank.name,
      status: "active",
      lease_id: null,
      lease_until: null,
    };
    const saved = await db
      .from("cooperative_receiving_accounts")
      .update(values)
      .eq("id", a.id)
      .eq("lease_id", lease)
      .select("id")
      .single();
    if (saved.error)
      throw new ReceivingAccountError(
        "Account details could not be saved. Retry to recover the same account.",
      );
    return publicAccount({ ...values, mode });
  } catch (e) {
    await db
      .from("cooperative_receiving_accounts")
      .update({ lease_id: null, lease_until: null })
      .eq("id", a.id)
      .eq("lease_id", lease);
    throw e;
  }
}
