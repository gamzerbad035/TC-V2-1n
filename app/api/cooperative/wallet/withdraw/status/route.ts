import { sendActivitySMS } from "@/lib/activity-sms";
import { NextResponse } from "next/server";
import { cooperativeActor, recordAdminEvent } from "@/lib/console/server";
import { createAdminClient } from "@/lib/supabase/server";
import { paymentSettings, provider } from "@/lib/cooperative-wallet";
export async function POST(request: Request) {
  const actor = await cooperativeActor();
  if (!actor)
    return NextResponse.json(
      { error: "Administrator required" },
      { status: 403 },
    );
  try {
    const { id } = await request.json();
    const settings = await paymentSettings(actor.organizationId);
    const mode = settings.secret_key.startsWith("sk_test_") ? "test" : "live";
    const db = createAdminClient();
    const { data: op } = await db
      .from(
        mode === "test"
          ? "test_wallet_operations"
          : "cooperative_wallet_operations",
      )
      .select("id,reference,status,amount")
      .eq("id", id)
      .eq("organization_id", actor.organizationId)
      .eq("kind", "payout")
      .maybeSingle();
    if (!op)
      return NextResponse.json({ error: "Payout not found" }, { status: 404 });
    if (op.status !== "pending")
      return NextResponse.json({ status: op.status });
    const result = await provider(
      "transfer/verify/" + encodeURIComponent(op.reference),
      settings.secret_key,
    );
    if (
      (result.domain && result.domain !== mode) ||
      result.reference !== op.reference ||
      result.currency !== "NGN" ||
      result.amount !== Math.round(Number(op.amount) * 100)
    )
      return NextResponse.json(
        { error: "Payout reference mismatch" },
        { status: 409 },
      );
    let status = "pending";
    if (["success", "failed", "reversed"].includes(result.status)) {
      status = result.status === "success" ? "completed" : "failed";
      const { error } = await db.rpc(
        mode === "test"
          ? "settle_test_cooperative_payout"
          : "settle_cooperative_payout",
        {
          p_id: op.id,
          p_org: actor.organizationId,
          p_status: status,
        },
      );
      if (error) throw error;
      await sendActivitySMS({
        org: actor.organizationId,
        event:
          status === "completed"
            ? "wallet.withdrawal_completed"
            : "wallet.withdrawal_failed",
        reference: op.reference,
        amount: Number(op.amount),
        mode,
      });
      await recordAdminEvent(
        request,
        actor,
        "wallet.payout_" + status,
        "success",
        { id },
      );
    }
    return NextResponse.json({ status });
  } catch {
    return NextResponse.json(
      {
        error:
          "Provider has not confirmed this payout. Keep its reference for reconciliation.",
      },
      { status: 503 },
    );
  }
}
