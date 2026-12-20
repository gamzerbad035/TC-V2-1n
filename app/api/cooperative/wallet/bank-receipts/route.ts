import { sendActivityNotification } from "@/lib/activity-sms";
import { NextResponse } from "next/server";
import { z } from "zod";
import { cooperativeActor, recordAdminEvent } from "@/lib/console/server";
import { createAdminClient } from "@/lib/supabase/server";
const allocation = z.object({
  receiptId: z.string().uuid(),
  memberId: z.string().uuid().nullable(),
  note: z.string().trim().min(10).max(500),
});
export async function GET() {
  const actor = await cooperativeActor();
  if (!actor)
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  const { data, error } = await createAdminClient()
    .from("paystack_bank_receipts")
    .select(
      "id,reference,amount,provider_fee,mode,status,member_id,created_at,allocation_note",
    )
    .eq("organization_id", actor.organizationId)
    .not("reference", "like", "TCM-%")
    .order("created_at", { ascending: false })
    .limit(100);
  return error
    ? NextResponse.json({ error: "Receipts unavailable" }, { status: 503 })
    : NextResponse.json({ receipts: data });
}
export async function POST(request: Request) {
  const actor = await cooperativeActor();
  if (!actor)
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  const parsed = allocation.safeParse(await request.json());
  if (!parsed.success)
    return NextResponse.json(
      {
        error:
          "Select a receipt, a destination, and provide an allocation reason (at least 10 characters).",
      },
      { status: 400 },
    );
  const b = parsed.data;
  const { data, error } = await createAdminClient().rpc(
    "allocate_paystack_receipt",
    {
      p_id: b.receiptId,
      p_org: actor.organizationId,
      p_member: b.memberId,
      p_actor: actor.userId,
      p_note: b.note,
    },
  );
  if (error)
    return NextResponse.json(
      {
        error:
          "Receipt could not be allocated. Refresh and check its status and member.",
      },
      { status: 409 },
    );
  if (data?.success && !data.replayed && b.memberId) {
    try {
      const { data: receipt, error: readError } = await createAdminClient()
        .from("paystack_bank_receipts")
        .select("member_id,reference,amount,provider_fee")
        .eq("organization_id", actor.organizationId)
        .eq("id", b.receiptId)
        .eq("status", "member")
        .eq("member_id", b.memberId)
        .eq("mode", "live")
        .maybeSingle();
      if (!readError && receipt) {
        await sendActivityNotification({
          org: actor.organizationId,
          member: receipt.member_id,
          event: "wallet.deposit",
          reference: receipt.reference,
          mode: "live",
          amount: Number(receipt.amount) - Number(receipt.provider_fee),
        });
      }
    } catch {
      console.error("Bank receipt notification unavailable");
    }
  }
  await recordAdminEvent(
    request,
    actor,
    "wallet.bank_transfer_allocated",
    "success",
    {
      receipt_id: b.receiptId,
      member_id: b.memberId,
      replayed: !!data?.replayed,
    },
  );
  return NextResponse.json(data);
}
