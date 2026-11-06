import { sendActivitySMS } from "@/lib/activity-sms";
import { createAdminClient } from "@/lib/supabase/server";
// The caller verifies the provider response using this organization's merchant key.
export async function settleVerifiedCheckout(
  d: any,
  org: string,
  mode: string,
) {
  if (
    d.status !== "success" ||
    d.currency !== "NGN" ||
    d.domain !== mode ||
    !Number.isSafeInteger(d.amount) ||
    d.amount <= 0 ||
    !Number.isSafeInteger(d.fees) ||
    d.fees < 0 ||
    d.fees >= d.amount ||
    !d.id ||
    d.metadata?.organization_id !== org
  )
    throw Error("Payment details do not match");
  const db = createAdminClient(),
    member = d.metadata?.payment_type === "member_wallet",
    cooperative = d.metadata?.payment_type === "cooperative_wallet";
  if (!member && !cooperative) throw Error("Unsupported payment intent");
  const { data: intent, error } = await db
    .from(member ? "member_payment_intents" : "cooperative_payment_intents")
    .select("*")
    .eq("reference", d.reference)
    .eq("organization_id", org)
    .eq("id", d.metadata.intent_id)
    .maybeSingle();
  if (
    error ||
    !intent ||
    d.amount !== Math.round(Number(intent.amount) * 100) ||
    (member && intent.member_id !== d.metadata.member_id)
  )
    throw Error("Saved payment intent mismatch");
  const notify = () =>
    sendActivitySMS({
      org,
      member: member ? intent.member_id : null,
      event: "wallet.deposit",
      reference: d.reference,
      amount: (d.amount - d.fees) / 100,
      mode,
    });
  if (mode === "test") {
    const result = await db.rpc("record_test_checkout", {
      p_org: org,
      p_intent: intent.id,
      p_member: member ? intent.member_id : null,
      p_reference: d.reference,
      p_provider: String(d.id),
      p_amount: d.amount / 100,
      p_fee: d.fees / 100,
    });
    if (result.error)
      throw Error(
        "Test wallet credit could not be saved. Retry verification; do not pay again.",
      );
    await notify();
    return { ...result.data, message: "Payment verified and wallet credited." };
  }
  if (member) {
    const result = await db.rpc("record_paystack_receipt", {
      p_org: org,
      p_account: null,
      p_reference: d.reference,
      p_provider: String(d.id),
      p_mode: mode,
      p_amount: d.amount / 100,
      p_fee: d.fees / 100,
      p_member: intent.member_id,
    });
    if (result.error)
      throw Error("Wallet credit could not be saved; retry verification");
    await notify();
    return {
      success: true,
      message: "Payment verified and wallet credited after the provider fee.",
    };
  }
  const { data: existing, error: existingError } = await db
    .from("cooperative_wallet_operations")
    .select("status,organization_id,kind")
    .eq("id", intent.id)
    .maybeSingle();
  if (existingError) throw existingError;
  if (existing) {
    if (
      existing.status !== "completed" ||
      existing.organization_id !== org ||
      existing.kind !== "deposit"
    )
      throw Error("Payment operation mismatch");
    await notify();
    return { success: true, replayed: true };
  }
  const result = await db.rpc("cooperative_wallet_operation", {
    p_id: intent.id,
    p_org: org,
    p_actor: intent.created_by,
    p_kind: "deposit",
    p_amount: (d.amount - d.fees) / 100,
    p_member: null,
    p_reference: d.reference,
    p_note: `Verified Paystack deposit; gross NGN ${d.amount / 100}; provider fee NGN ${d.fees / 100}`,
  });
  if (result.error)
    throw Error("Wallet credit could not be saved; retry verification");
  await notify();
  return result.data;
}
