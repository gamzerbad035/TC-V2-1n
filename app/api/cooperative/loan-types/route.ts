import { NextResponse } from "next/server";
import { staffSubscriptionActive } from "@/lib/staff-permissions";
import { staffOwner } from "@/lib/staff-owner";
import { recordAdminEvent } from "@/lib/console/server";
import { createAdminClient } from "@/lib/supabase/server";
import { lendingRuleInput, ownerRuleFields } from "@/lib/lending-rules";
export async function GET() {
  const actor = await staffOwner();
  if (!actor || !staffSubscriptionActive(actor.organization))
    return NextResponse.json(
      { error: "An owner with an active Standard or Premium plan is required" },
      { status: 403 },
    );
  const { data, error } = await createAdminClient()
    .from("loan_types")
    .select(ownerRuleFields)
    .eq("organization_id", actor.organizationId)
    .order("created_at", { ascending: false });
  return error
    ? NextResponse.json(
        { error: "Lending rules unavailable. Please retry." },
        { status: 503 },
      )
    : NextResponse.json(
        { loanTypes: data || [] },
        { headers: { "Cache-Control": "private, no-store" } },
      );
}
export async function POST(request: Request) {
  const actor = await staffOwner();
  if (!actor || !staffSubscriptionActive(actor.organization))
    return NextResponse.json(
      { error: "An owner with an active Standard or Premium plan is required" },
      { status: 403 },
    );
  const p = lendingRuleInput.safeParse(await request.json().catch(() => null));
  if (!p.success)
    return NextResponse.json(
      { error: p.error.issues[0].message },
      { status: 400 },
    );
  const { data, error } = await createAdminClient()
    .from("loan_types")
    .insert({ ...p.data, organization_id: actor.organizationId })
    .select(ownerRuleFields)
    .single();
  if (error)
    return NextResponse.json(
      { error: "Lending rules could not be saved" },
      { status: 503 },
    );
  await recordAdminEvent(request, actor, "loan.product_created", "success", {
    id: data.id,
  });
  return NextResponse.json({ loanType: data });
}
