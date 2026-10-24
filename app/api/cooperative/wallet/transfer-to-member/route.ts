import { sendActivitySMS } from "@/lib/activity-sms";
import { NextResponse } from "next/server";
import { cooperativeActor, recordAdminEvent } from "@/lib/console/server";
import { createAdminClient } from "@/lib/supabase/server";
import { operationInput, walletMode } from "@/lib/cooperative-wallet";
export async function POST(request: Request) {
  const actor = await cooperativeActor();
  if (!actor)
    return NextResponse.json(
      { error: "Administrator required" },
      { status: 403 },
    );
  try {
    const parsed = operationInput.safeParse(await request.json());
    if (!parsed.success || !parsed.data.memberId)
      return NextResponse.json(
        { error: "Valid request ID, active member and amount required" },
        { status: 400 },
      );
    const b = parsed.data;
    const mode = await walletMode(actor.organizationId);
    const { data, error } = await createAdminClient().rpc(
      mode === "test"
        ? "test_cooperative_operation"
        : "cooperative_wallet_operation",
      {
        p_id: b.requestId,
        p_org: actor.organizationId,
        p_actor: actor.userId,
        p_kind: "transfer",
        p_amount: b.amount,
        p_member: b.memberId,
        p_reference: "TCINT-" + b.requestId,
        p_note: b.description,
      },
    );
    if (error)
      return NextResponse.json(
        {
          error:
            error.code === "P0001"
              ? error.message
              : "Transfer unavailable; no changes were saved",
        },
        { status: 409 },
      );
    if (!data.replayed)
      await recordAdminEvent(
        request,
        actor,
        "wallet.member_transfer",
        "success",
        { memberId: b.memberId, amount: b.amount },
      );
    await sendActivitySMS({
      org: actor.organizationId,
      member: b.memberId,
      event: "wallet.transfer",
      reference: "TCINT-" + b.requestId,
      amount: b.amount,
      mode,
    });
    return NextResponse.json(data);
  } catch {
    return NextResponse.json(
      { error: "Unable to transfer funds" },
      { status: 503 },
    );
  }
}
