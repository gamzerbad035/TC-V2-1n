import { settleVerifiedCheckout } from "@/lib/paystack-checkout-settlement";
import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { provider } from "@/lib/cooperative-wallet";
import { keyFingerprint } from "@/lib/cooperative-receiving-account";
export function validPaystackSignature(
  body: string,
  signature: string | null,
  key: string,
) {
  if (!signature || !/^[a-f0-9]{128}$/i.test(signature)) return false;
  return timingSafeEqual(
    createHmac("sha512", key).update(body).digest(),
    Buffer.from(signature, "hex"),
  );
}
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
export async function processBankWebhook(request: Request, orgId?: string) {
  try {
    const raw = await request.text(),
      db = createAdminClient();
    const query = db.from("paystack_settings").select("secret_key,is_enabled");
    const { data: settings, error } = await (
      orgId
        ? query.eq("organization_id", orgId)
        : query.is("organization_id", null)
    ).maybeSingle();
    if (error || !settings?.secret_key)
      return NextResponse.json(
        { error: "Webhook integration unavailable" },
        { status: 503 },
      );
    const key = settings.secret_key;
    if (
      !validPaystackSignature(
        raw,
        request.headers.get("x-paystack-signature"),
        key,
      )
    )
      return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
    const event = JSON.parse(raw);
    if (event.event !== "charge.success")
      return NextResponse.json({ received: true });
    const ref = event.data?.reference;
    if (typeof ref !== "string" || ref.length > 200)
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
      if (
        account.customer_code !== p.customer ||
        account.key_fingerprint !== keyFingerprint(key)
      )
        throw Error("Account ownership mismatch");
      organizationId = account.organization_id;
    } else {
      // Legacy member DVAs remain supported only with an exact account AND customer
      // match under the merchant whose key verified this payment; never email/name.
      let q = db
        .from("members")
        .select(
          "id,organization_id,paystack_customer_code,paystack_dva_id,virtual_account_number,status",
        )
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
      let dva;
      if (member.paystack_dva_id) {
        dva = await provider(
          "dedicated_account/" + encodeURIComponent(member.paystack_dva_id),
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
        !dva.active ||
        !dva.assigned ||
        dva.account_number !== p.receiver ||
        dva.customer?.customer_code !== p.customer
      )
        throw Error("Inactive or reassigned account");
      organizationId = member.organization_id;
      memberId = member.id;
    }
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
    if (result.error) throw result.error;
    return NextResponse.json({ received: true });
  } catch {
    return NextResponse.json(
      { error: "Payment could not be reconciled; retry notification" },
      { status: 503 },
    );
  }
}
