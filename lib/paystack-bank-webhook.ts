import { sendActivitySMS } from "@/lib/activity-sms";
import { settleVerifiedCheckout } from "@/lib/paystack-checkout-settlement";
import { validPaystackSignature } from "@/lib/paystack-signature";
export { validPaystackSignature } from "@/lib/paystack-signature";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { paymentSettings, provider } from "@/lib/cooperative-wallet";
import { BASE_DOMAIN } from "@/lib/cooperative-domain-policy";
import { keyFingerprint } from "@/lib/cooperative-receiving-account";
export function checkedBankPayment(d: any, mode: string) {
  const receiver =
    d.authorization?.receiver_bank_account_number ||
    d.dedicated_account?.account_number;
  if (
    d.status !== "success" ||
    d.currency !== "NGN" ||
    d.domain !== mode ||
    ![d.channel, d.authorization?.channel].includes("dedicated_nuban") ||
    !Number.isSafeInteger(d.amount) ||
    d.amount <= 0 ||
    !Number.isSafeInteger(d.fees) ||
    d.fees < 0 ||
    d.fees >= d.amount ||
    !/^\d{10}$/.test(receiver || "") ||
    !d.customer?.customer_code ||
    !d.id ||
    typeof d.reference !== "string"
  )
    throw Error("Payment verification mismatch");
  return {
    receiver,
    customer: d.customer.customer_code,
    amount: d.amount / 100,
    fee: d.fees / 100,
    reference: d.reference,
    providerId: String(d.id),
  };
}
// Old Paystack events keep their original destination even after the
// merchant changes the URL. Only use the unsigned fields to select ONE
// candidate key. Never try keys in sequence or route using payer metadata.
async function legacyMemberRoute(
  db: ReturnType<typeof createAdminClient>,
  request: Request,
  raw: string,
) {
  const host = (
    request.headers.get("host") || new URL(request.url).host
  ).toLowerCase();
  if (
    process.env.VERCEL_ENV !== "production" ||
    host !== BASE_DOMAIN ||
    !/^[0-9a-f]{128}$/i.test(request.headers.get("x-paystack-signature") || "")
  )
    return null;
  const event = JSON.parse(raw);
  const d = event?.data;
  const receiver =
    d?.authorization?.receiver_bank_account_number ||
    d?.dedicated_account?.account_number;
  const customer = d?.customer?.customer_code;
  if (
    event?.event !== "charge.success" ||
    d?.domain !== "live" ||
    d.status !== "success" ||
    d.currency !== "NGN" ||
    ![d.channel, d.authorization?.channel].includes("dedicated_nuban") ||
    typeof receiver !== "string" ||
    !/^\d{10}$/.test(receiver) ||
    typeof customer !== "string" ||
    !/^CUS_[A-Za-z0-9]{1,100}$/.test(customer) ||
    (d.dedicated_account?.account_number &&
      d.dedicated_account.account_number !== receiver)
  )
    return null;
  const { data: link, error } = await db
    .from("member_deposit_accounts")
    .select(
      "id,organization_id,member_id,provider_account_id,result_at,key_fingerprint",
    )
    .eq("account_number", receiver)
    .eq("customer_code", customer)
    .maybeSingle();
  if (
    error ||
    !link?.organization_id ||
    !link.member_id ||
    !link.id ||
    !/^\d+$/.test(link.provider_account_id) ||
    !Number.isFinite(Date.parse(link.result_at))
  )
    return null;
  const settings = await paymentSettings(link.organization_id);
  if (
    settings.managed_by_platform ||
    !settings.secret_key.startsWith("sk_live_") ||
    keyFingerprint(settings.secret_key) !== link.key_fingerprint
  )
    return null;
  return { link, receiver, customer, key: settings.secret_key };
}

export async function processBankWebhook(request: Request, orgId?: string) {
  let stage = "settings";
  try {
    const raw = await request.text(),
      db = createAdminClient();
    const query = db.from("paystack_settings").select("secret_key,is_enabled");
    const { data: settings, error } = await (
      orgId
        ? query.eq("organization_id", orgId)
        : query.is("organization_id", null)
    ).maybeSingle();
    // An explicit cooperative endpoint or an existing platform integration
    // must always use its own credential, even on signature failure.
    const legacy =
      !orgId && !error && !settings
        ? await legacyMemberRoute(db, request, raw)
        : null;
    const key = legacy?.key || settings?.secret_key;
    const unavailable = () =>
      NextResponse.json(
        { error: "Webhook integration unavailable" },
        { status: 503 },
      );
    if (error || !key) return unavailable();
    if (legacy) orgId = legacy.link.organization_id;
    if (
      !validPaystackSignature(
        raw,
        request.headers.get("x-paystack-signature"),
        key,
      )
    ) {
      if (legacy) return unavailable();
      return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
    }
    stage = "verify";
    const event = JSON.parse(raw);
    if (event.event !== "charge.success")
      return NextResponse.json({ received: true });
    const ref = event.data?.reference;
    if (typeof ref !== "string" || !ref || ref.length > 200)
      return NextResponse.json({ error: "Invalid reference" }, { status: 400 });
    const verified = await provider(
      "transaction/verify/" + encodeURIComponent(ref),
      key,
    );
    const mode = key.startsWith("sk_test_") ? "test" : "live";
    if (
      verified.reference !== ref ||
      String(event.data.id) !== String(verified.id)
    )
      throw Error("Provider reference mismatch");
    if (legacy) {
      const paid = Date.parse(verified.paid_at || verified.paidAt || "");
      const issued = Date.parse(legacy.link.result_at);
      const confirmed = checkedBankPayment(verified, "live");
      if (
        confirmed.customer !== legacy.customer ||
        confirmed.receiver !== legacy.receiver ||
        verified.amount !== event.data.amount ||
        !Number.isFinite(paid) ||
        paid < issued ||
        paid > Date.now() ||
        (verified.created_at && !(Date.parse(verified.created_at) >= issued)) ||
        (verified.dedicated_account?.account_number &&
          verified.dedicated_account.account_number !== legacy.receiver)
      )
        throw Error("Unconfirmed legacy transfer");
    }
    if (
      verified.channel !== "dedicated_nuban" &&
      verified.authorization?.channel !== "dedicated_nuban"
    ) {
      if (!orgId)
        return NextResponse.json({ received: true, type: "platform_payment" });
      if (
        !["member_wallet", "cooperative_wallet"].includes(
          verified.metadata?.payment_type,
        )
      )
        return NextResponse.json({ received: true, type: "other_payment" });
      await settleVerifiedCheckout(verified, orgId, mode);
      return NextResponse.json({ received: true });
    }
    stage = "owner";
    const p = checkedBankPayment(verified, mode);
    let receivingQuery = db
      .from("cooperative_receiving_accounts")
      .select("id,organization_id,customer_code,key_fingerprint")
      .eq("account_number", p.receiver)
      .eq("mode", mode)
      .eq("status", "active");
    if (orgId) receivingQuery = receivingQuery.eq("organization_id", orgId);
    const { data: account, error: accountError } =
      await receivingQuery.maybeSingle();
    if (accountError) throw accountError;
    let organizationId = orgId,
      memberId: string | null = null;
    if (account) {
      if (legacy) throw Error("Ambiguous receiving account");
      if (
        account.customer_code !== p.customer ||
        account.key_fingerprint !== keyFingerprint(key)
      )
        throw Error("Account ownership mismatch");
      organizationId = account.organization_id;
    } else {
      const linked =
        orgId && mode === "live"
          ? await db
              .from("member_deposit_accounts")
              .select("id,member_id,provider_account_id,result_at")
              .eq("organization_id", orgId)
              .eq("key_fingerprint", keyFingerprint(key))
              .eq("account_number", p.receiver)
              .eq("customer_code", p.customer)
              .maybeSingle()
          : null;
      if (linked?.error) throw Error("Account lookup unavailable");
      const binding = linked?.data;
      if (
        legacy &&
        (!binding ||
          binding.id !== legacy.link.id ||
          binding.member_id !== legacy.link.member_id ||
          binding.provider_account_id !== legacy.link.provider_account_id ||
          binding.result_at !== legacy.link.result_at)
      )
        throw Error("Deposit account changed");
      // Legacy member DVAs remain supported only with an exact account AND customer
      // match under the merchant whose key verified this payment; never email/name.
      let q = db
        .from("members")
        .select(
          "id,organization_id,paystack_customer_code,virtual_account_number,status",
        );
      q = binding
        ? q.eq("id", binding.member_id)
        : q
            .eq("virtual_account_number", p.receiver)
            .eq("paystack_customer_code", p.customer);
      if (orgId) q = q.eq("organization_id", orgId);
      const { data: member, error } = await q.maybeSingle();
      if (error || !member || member.status !== "active")
        throw Error("No verified receiving-account owner");
      if (!orgId) {
        const { data: own, error: ownError } = await db
          .from("paystack_settings")
          .select("secret_key")
          .eq("organization_id", member.organization_id)
          .maybeSingle();
        if (ownError || (own?.secret_key && own.secret_key !== key))
          throw Error("Wrong merchant integration");
      }
      // Confirm the account assignment is still active at Paystack before crediting.
      stage = "assignment";
      let dva;
      if (binding && /^\d+$/.test(binding.provider_account_id)) {
        dva = await provider(
          "dedicated_account/" + binding.provider_account_id,
          key,
        );
      } else {
        const customer = await provider(
          "customer/" + encodeURIComponent(p.customer),
          key,
        );
        const accounts = await provider(
          "dedicated_account?customer=" +
            encodeURIComponent(customer.id) +
            "&active=true&currency=NGN",
          key,
        );
        const matches = Array.isArray(accounts)
          ? accounts.filter(
              (a) =>
                a.account_number === p.receiver &&
                a.customer?.customer_code === p.customer,
            )
          : [];
        if (matches.length !== 1)
          throw Error("Legacy account requires provider reconciliation");
        dva = matches[0];
      }
      if (
        (binding &&
          (String(dva.id) !== binding.provider_account_id ||
            dva.currency !== "NGN")) ||
        dva.active !== true ||
        dva.assigned !== true ||
        dva.account_number !== p.receiver ||
        dva.customer?.customer_code !== p.customer
      )
        throw Error("Inactive or reassigned account");
      organizationId = member.organization_id;
      memberId = member.id;
    }
    stage = "receipt";
    const result = await db.rpc("record_paystack_receipt", {
      p_org: organizationId,
      p_account: account?.id || null,
      p_reference: p.reference,
      p_provider: p.providerId,
      p_mode: mode,
      p_amount: p.amount,
      p_fee: p.fee,
      p_member: memberId,
    });
    if (result.error || !result.data) throw Error("Receipt unavailable");
    stage = "notification";
    if (organizationId)
      await sendActivitySMS({
        org: organizationId,
        member: memberId,
        event: memberId ? "wallet.deposit" : "wallet.receipt_pending",
        reference: p.reference,
        amount: p.amount - p.fee,
        mode,
      });
    return NextResponse.json({ received: true });
  } catch {
    console.warn("Paystack bank webhook could not complete", { stage });
    return NextResponse.json(
      { error: "Payment could not be reconciled; retry notification" },
      { status: 503 },
    );
  }
}
