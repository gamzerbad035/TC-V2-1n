import {hasSameRequestOrigin} from "@/lib/request-origin";
import { sendActivitySMS } from "@/lib/activity-sms";
import { NextResponse } from "next/server";
import { cooperativeActor, recordAdminEvent } from "@/lib/console/server";
import { createAdminClient } from "@/lib/supabase/server";
import {
  operationInput,
  paymentSettings,
  provider,
} from "@/lib/cooperative-wallet";
export async function POST(request: Request) {
  if (!request.headers.get("origin") || !hasSameRequestOrigin(request))
    return NextResponse.json({error:"Use the cooperative wallet."},{status:403});
  const actor = await cooperativeActor();
  if (!actor)
    return NextResponse.json(
      { error: "Administrator required" },
      { status: 403 },
    );
  const db = createAdminClient();
  let mode = "live";
  let reserved = false,
    transferStarted = false,
    id = "";
  try {
    const body = await request.json();
    const parsed = operationInput.safeParse(body);
    if (!parsed.success || !parsed.data.bankCode || !parsed.data.accountNumber)
      return NextResponse.json(
        { error: "Valid amount, request ID and bank account required" },
        { status: 400 },
      );
    const b = parsed.data;
    id = b.requestId;
    const settings = await paymentSettings(actor.organizationId);
    mode = settings.secret_key.startsWith("sk_test_") ? "test" : "live";
    if(body.mode!==mode || body.managed!==!!settings.managed_by_platform || (mode==="live" && process.env.VERCEL_ENV!=="production"))
      return NextResponse.json({error:"Payout connection or mode changed. Refresh the wallet before submitting."},{status:409});
    // Verify the account server-side rather than trusting a client-supplied account name.
    const account = await provider(
      `bank/resolve?account_number=${b.accountNumber}&bank_code=${b.bankCode}`,
      settings.secret_key,
    );
    const recipient = await provider("transferrecipient", settings.secret_key, {
      type: "nuban",
      name: account.account_name,
      account_number: b.accountNumber,
      bank_code: b.bankCode,
      currency: "NGN",
    });
    const { data, error } = await db.rpc(
      mode === "test"
        ? "test_cooperative_operation"
        : "cooperative_wallet_operation",
      {
        p_id: id,
        p_org: actor.organizationId,
        p_actor: actor.userId,
        p_kind: "payout",
        p_amount: b.amount,
        p_member: null,
        p_reference: "TCOUT-" + id,
        p_note: b.description,
      },
    );
    if (error)
      return NextResponse.json(
        {
          error:
            error.code === "P0001"
              ? error.message
              : "Payout reservation unavailable",
        },
        { status: 409 },
      );
    if (data.replayed) return NextResponse.json(data);
    reserved = true;
    transferStarted = true;
    const payout = await provider("transfer", settings.secret_key, {
      source: "balance",
      amount: Math.round(b.amount * 100),
      recipient: recipient.recipient_code,
      reference: "TCOUT-" + id,
      reason: b.description,
    });
    if (payout.reference !== "TCOUT-"+id || payout.amount !== Math.round(b.amount*100) ||
        payout.currency!=="NGN" || (payout.domain && payout.domain!==mode))
      throw Error("Confirm the payout status before retrying.");
    if (["success", "failed", "reversed"].includes(payout.status)) {
      const { error: settleError } = await db.rpc(
        mode === "test"
          ? "settle_test_cooperative_payout"
          : "settle_cooperative_payout",
        {
          p_id: id,
          p_org: actor.organizationId,
          p_status: payout.status === "success" ? "completed" : "failed",
        },
      );
      if (settleError)
        throw Error("Payout sent; refresh its status before retrying");
    }
    await sendActivitySMS({
      org: actor.organizationId,
      event:
        payout.status === "success"
          ? "wallet.withdrawal_completed"
          : ["failed", "reversed"].includes(payout.status)
            ? "wallet.withdrawal_failed"
            : "wallet.withdrawal_pending",
      reference: "TCOUT-" + id,
      amount: b.amount,
      mode,
    });
    if (["failed", "reversed"].includes(payout.status))
      return NextResponse.json(
        {
          error:
            "The payout failed. Reserved funds were returned to the cooperative wallet.",
        },
        { status: 409 },
      );
    await recordAdminEvent(
      request,
      actor,
      "wallet.payout_requested",
      "success",
      { id, amount: b.amount, providerStatus: payout.status },
    );
    return NextResponse.json({
      success: true,
      status: payout.status === "success" ? "completed" : "pending",
      id,
      message:
        payout.status === "success" ? "Bank payout confirmed." : payout.status === "otp"
          ? "Authorize this transfer in your Paystack dashboard, then check its status."
          : "Payout submitted. Funds remain reserved until its outcome is confirmed.",
    });
  } catch (e) {
    if (reserved && !transferStarted)
      await db.rpc(
        mode === "test"
          ? "settle_test_cooperative_payout"
          : "settle_cooperative_payout",
        {
          p_id: id,
          p_org: actor.organizationId,
          p_status: "failed",
        },
      );
    return NextResponse.json(
      {
        error: reserved
          ? "Payout outcome is unconfirmed. Funds remain reserved; check status before starting another withdrawal."
          : e instanceof Error
            ? e.message
            : "Payout unavailable",
      },
      { status: 503 },
    );
  }
}
