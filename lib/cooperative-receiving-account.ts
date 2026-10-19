import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/server";
import {
  paymentSettings,
  provider,
  findPaystackCustomer,
} from "@/lib/cooperative-wallet";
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
export async function generateReceivingAccount(
  org: string,
  input: z.infer<typeof accountProfile>,
) {
  const db = createAdminClient(),
    settings = await paymentSettings(org),
    key = settings.secret_key;
  const mode = key.startsWith("sk_test_") ? "test" : "live",
    lease = randomUUID();
  const { data: a, error } = await db.rpc(
    "claim_cooperative_receiving_account",
    { p_org: org, p_key: keyFingerprint(key), p_mode: mode, p_lease: lease },
  );
  if (error)
    throw Error(
      "Account setup is in progress or this Paystack integration is already assigned. Contact support if this continues.",
    );
  if (a.status === "active") return publicAccount(a);
  try {
    let customer;
    if (a.customer_code) {
      customer = await provider(
        "customer/" + encodeURIComponent(a.customer_code),
        key,
      );
    } else {
      customer =
        (await findPaystackCustomer(input.email, key)) ||
        (await provider("customer", key, {
          ...input,
          consent: undefined,
          metadata: {
            trustcoop_cooperative_id: org,
            trustcoop_account_purpose: "cooperative_receiving",
          },
        }));
      // Never attach a customer/account already assigned to another owner.
      if (
        customer.metadata?.trustcoop_cooperative_id !== org ||
        customer.metadata?.trustcoop_account_purpose !== "cooperative_receiving"
      )
        throw Error(
          "This customer email is already used for another payment account. Use a dedicated cooperative contact email.",
        );
      const saved = await db
        .from("cooperative_receiving_accounts")
        .update({
          customer_code: customer.customer_code,
          customer_id: String(customer.id),
        })
        .eq("id", a.id)
        .eq("lease_id", lease);
      if (saved.error)
        throw Error("Could not save payment customer. Retry account setup.");
    }
    const accounts = await provider(
      "dedicated_account?customer=" +
        encodeURIComponent(customer.id) +
        "&active=true&currency=NGN",
      key,
    );
    const matched = Array.isArray(accounts)
      ? accounts.filter(
          (d) =>
            d.active &&
            d.currency === "NGN" &&
            d.customer?.customer_code === customer.customer_code,
        )
      : [];
    if (matched.length > 1)
      throw Error(
        "More than one receiving account exists. Contact support to reconcile the account.",
      );
    const d =
      matched[0] ||
      (await provider("dedicated_account", key, {
        customer: customer.customer_code,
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
      throw Error(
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
      throw Error(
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
