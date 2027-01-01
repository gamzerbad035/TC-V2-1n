import { depositRequest } from "@/lib/deposit-request";
import { randomUUID } from "node:crypto";
import { getMemberSession } from "@/lib/member-auth";
import { hasSameRequestOrigin } from "@/lib/request-origin";
import { createAdminClient } from "@/lib/supabase/server";
import { allowAuthRequest } from "@/lib/auth-actions";
import { keyFingerprint } from "@/lib/cooperative-receiving-account";
import {
  paymentSettings,
  provider,
  findPaystackCustomer,
} from "@/lib/cooperative-wallet";
const reply = (body: object, status = 200) =>
  Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
const reject = (error: string, status = 409) => reply({ error }, status);
async function handle(req: Request) {
  const member = await getMemberSession();
  if (!member || member.requirePasswordChange || member.status !== "active")
    return reject("Active member required.", 403);
  const org = member.organizationId,
    id = member.memberId,
    db = createAdminClient();
  const settings = await db
    .from("paystack_settings")
    .select("member_accounts_enabled")
    .eq("organization_id", org)
    .maybeSingle();
  if (settings.error)
    return reject("Could not check your payment method.", 503);
  const available = !!settings.data?.member_accounts_enabled;
  let key = "";
  try {
    key = (await paymentSettings(org)).secret_key;
  } catch {}
  if (process.env.VERCEL_ENV !== "production" || !key.startsWith("sk_live_"))
    return req.method === "GET"
      ? reply({ available: false })
      : reject("Personal numbers require live Paystack.");
  const hash = keyFingerprint(key);
  const row = await db
    .from("member_deposit_accounts")
    .select(
      "account_name,account_number,bank_name,request_stage,validation_consent_at,customer_code,deposit_email,lease_until,result_at,consent_at",
    )
    .eq("organization_id", org)
    .eq("member_id", id)
    .eq("key_fingerprint", hash)
    .maybeSingle();
  if (row.error)
    return reject("Account details unavailable. Refresh your wallet.", 503);
  if (row.data?.account_number) {
    const { account_number, account_name, bank_name } = row.data;
    return reply({ account: { account_number, account_name, bank_name } });
  }
  const request =
    row.data &&
    (row.data.request_stage || row.data.lease_until || !row.data.deposit_email)
      ? depositRequest(row.data)
      : null;
  if (req.method === "GET") {
    if (!available) return reply({ available: false, request });
    const identity = await db.rpc("member_identity_current", {
      p_org: org,
      p_member: id,
    });
    if (identity.error || typeof identity.data !== "boolean")
      return reject(
        "Could not refresh identity status. Retry in a moment.",
        503,
      );
    const validation =
      row.data?.request_stage === "validation" &&
      !!row.data.customer_code &&
      !row.data.lease_until;
    const recent =
      !!row.data?.validation_consent_at &&
      Date.parse(row.data.validation_consent_at) > Date.now() - 86400000;
    return reply({
      validation: validation ? (recent ? "submitted" : "required") : null,
      available,
      request,
      canChangeEmail:
        identity.data === true &&
        row.data?.request_stage === "ownership" &&
        !row.data.customer_code &&
        !row.data.lease_until,
      depositEmail: row.data?.deposit_email || null,
      verified: identity.data === true,
    });
  }
  const input = await req.json().catch(() => null);
  if (
    !req.headers.get("origin") ||
    !hasSameRequestOrigin(req) ||
    !available ||
    input?.consent !== true
  )
    return reject("Confirm your consent on the wallet page.", 403);
  if (!(await allowAuthRequest("member-account:" + org + ":" + id, 3)))
    return reject("Please wait before trying again.", 429);
  const lease = randomUUID();
  const { data: a, error } = await db.rpc("reserve_member_deposit", {
    p_org: org,
    p_member: id,
    p_key: hash,
    p_lease: lease,
  });
  if (error || !a)
    return reject(
      error?.code === "P0001"
        ? error.message
        : "Refresh and check membership details.",
    );
  const save = async (patch: Record<string, unknown>) => {
    const r = await db
      .from("member_deposit_accounts")
      .update(patch)
      .eq("id", a.id)
      .eq("organization_id", org)
      .eq("member_id", id)
      .eq("lease", lease)
      .select("id")
      .single();
    if (r.error || !r.data) throw Error("Reservation changed");
  };
  let stage: "customer" | "ownership" | "list" | "issue" | "confirm" | "save" =
    "customer";
  try {
    const details = {
      first_name: a.first_name,
      last_name: a.last_name,
      phone: a.phone,
    };
    const customer = a.code
      ? await provider("customer/" + encodeURIComponent(a.code), key)
      : (await findPaystackCustomer(a.email, key)) ||
        (await provider("customer", key, {
          ...details,
          email: a.email,
          metadata: {
            trustcoop_member_id: id,
            trustcoop_cooperative_id: org,
            trustcoop_account_purpose: "member_deposit",
          },
        }));
    stage = "ownership";
    const code = customer?.customer_code;
    let meta = customer?.metadata || {};
    if (typeof meta === "string") meta = JSON.parse(meta);
    if (!meta || (Array.isArray(meta) && meta.length > 0))
      throw Error("Unknown metadata");
    const same = (v: string, w: string) =>
      !v || v.trim().toLowerCase() === w.trim().toLowerCase();
    if (
      !customer?.id ||
      !code ||
      customer.email?.toLowerCase() !== a.email ||
      (a.code && code !== a.code) ||
      (customer.domain && customer.domain !== "live") ||
      typeof meta !== "object" ||
      !same(customer.first_name, a.first_name) ||
      !same(customer.last_name, a.last_name) ||
      (customer.phone &&
        customer.phone.replace(/\D/g, "").slice(-10) !==
          a.phone.replace(/\D/g, "").slice(-10)) ||
      [meta.member_id, meta.trustcoop_member_id].some((v) => v && v !== id) ||
      [meta.organization_id, meta.trustcoop_cooperative_id].some(
        (v) => v && v !== org,
      ) ||
      (meta.trustcoop_account_purpose &&
        meta.trustcoop_account_purpose !== "member_deposit")
    )
      throw Error("Customer ownership");
    stage = "list";
    const accounts = await provider(
      "dedicated_account?customer=" + encodeURIComponent(customer.id),
      key,
    );
    stage = "ownership";
    // Never adopt a previously issued account on the strength of an email address.
    if (
      !Array.isArray(accounts) ||
      accounts.length > 1 ||
      (accounts.length && !a.code)
    )
      throw Error("Ownership review");
    if (!a.code) await save({ customer_code: code });
    if (
      !accounts.length &&
      a.needs_validation &&
      a.code === code &&
      input.validationConsent === true
    ) {
      const release = () =>
        save({
          lease: null,
          lease_until: null,
          request_stage: "validation",
          result_at: new Date().toISOString(),
        });
      stage = "issue";
      const { data: bank, error: missing } = await db.rpc(
        "member_bank_validation",
        {
          p_org: org,
          p_member: id,
          p_lease: lease,
          p_code: code,
          p_consent: true,
        },
      );
      if (!bank || missing) {
        await release();
        return reject(
          "Bank verification is unavailable. Ask your cooperative to check your registered bank details and BVN. Never send them in chat.",
        );
      }
      try {
        await provider(
          "customer/" + encodeURIComponent(code) + "/identification",
          key,
          {
            country: "NG",
            type: "bank_account",
            first_name: a.first_name,
            last_name: a.last_name,
            bank_code: bank.bank_code,
            account_number: bank.account_number,
            bvn: bank.bvn,
          },
        );
      } catch {
        await release();
        return reject(
          "Paystack did not confirm the bank check. Contact your cooperative before retrying.",
        );
      }
      await release();
      return reply({ validation: "submitted" }, 202);
    }
    stage = "issue";
    const d =
      accounts[0] ||
      (await provider("dedicated_account", key, {
        customer: code,
        ...details,
      }));
    stage = "confirm";
    if (
      !d?.id ||
      !d.active ||
      !d.assigned ||
      d.customer?.customer_code !== code ||
      d.currency !== "NGN" ||
      !/^\d{10}$/.test(d.account_number) ||
      !d.account_name ||
      !d.bank?.name
    )
      throw Error("Unverified assignment");
    const account = {
      account_name: d.account_name,
      account_number: d.account_number,
      bank_name: d.bank.name,
    };
    stage = "save";
    await save({
      ...account,
      provider_account_id: String(d.id),
      request_stage: null,
      result_at: new Date().toISOString(),
      lease: null,
      lease_until: null,
    });
    return reply({ account });
  } catch (cause) {
    const category =
      stage === "issue" &&
      cause instanceof Error &&
      cause.message.startsWith("Paystack requires customer validation")
        ? "validation"
        : stage;
    await save({
      lease: null,
      lease_until: null,
      request_stage: category,
      result_at: new Date().toISOString(),
    }).catch(() => {});
    const message = {
      customer:
        "Paystack could not confirm your customer profile. Ask your cooperative to check the payment connection and your registered details.",
      ownership:
        "We could not safely link this Paystack customer to your membership. Ask your cooperative to review the customer and any existing accounts before retrying.",
      list: "Paystack could not check for an existing account. Ask your cooperative to confirm dedicated account access.",
      issue:
        cause instanceof Error &&
        cause.message.startsWith("Paystack requires customer validation")
          ? "Paystack requires a separate customer check. Ask your cooperative for the next step. Do not send ID documents in chat."
          : "Paystack could not issue a number. Ask your cooperative to check the merchant’s eligibility for dedicated accounts.",
      confirm:
        "The account assignment could not be confirmed. Contact support before making a transfer.",
      save: "Your deposit number could not be saved. Refresh the wallet or contact support before transferring.",
    };
    return reply(
      {
        code: "personal_account_" + stage,
        error: message[stage] + " You can still use Fund Wallet.",
      },
      409,
    );
  }
}
export { handle as GET, handle as POST };
