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
    const { reference } = await request.json();
    if (
      typeof reference !== "string" ||
      !/^TCDEP-[a-f0-9-]{36}$/i.test(reference)
    )
      return NextResponse.json(
        { error: "Unknown payment reference" },
        { status: 400 },
      );
    const db = createAdminClient();
    const { data: intent, error } = await db
      .from("cooperative_payment_intents")
      .select("*")
      .eq("reference", reference)
      .eq("organization_id", actor.organizationId)
      .eq("created_by", actor.userId)
      .maybeSingle();
    if (error || !intent)
      return NextResponse.json(
        { error: "Payment request not found for this administrator" },
        { status: 404 },
      );
    const settings = await paymentSettings(actor.organizationId),
      paid = await provider(
        "transaction/verify/" + encodeURIComponent(reference),
        settings.secret_key,
      );
    if (
      paid.status !== "success" ||
      paid.reference !== reference ||
      paid.currency !== "NGN" ||
      paid.amount !== Math.round(Number(intent.amount) * 100) ||
      paid.metadata?.intent_id !== intent.id ||
      paid.metadata?.organization_id !== actor.organizationId ||
      paid.metadata?.payment_type !== "cooperative_wallet"
    )
      return NextResponse.json(
        {
          error:
            "Payment is not confirmed or its details do not match the saved request",
        },
        { status: 409 },
      );
    const { data, error: writeError } = await db.rpc(
      "cooperative_wallet_operation",
      {
        p_id: intent.id,
        p_org: actor.organizationId,
        p_actor: actor.userId,
        p_kind: "deposit",
        p_amount: Number(intent.amount),
        p_member: null,
        p_reference: reference,
        p_note: "Verified Paystack deposit",
      },
    );
    if (writeError)
      throw Error(
        "Payment verified but credit could not be saved. Retry verification with the same reference.",
      );
    if (!data.replayed)
      await recordAdminEvent(
        request,
        actor,
        "wallet.deposit_verified",
        "success",
        { reference, amount: intent.amount },
      );
    return NextResponse.json(data);
  } catch (e) {
    return NextResponse.json(
      {
        error:
          e instanceof Error ? e.message : "Payment verification unavailable",
      },
      { status: 503 },
    );
  }
}
