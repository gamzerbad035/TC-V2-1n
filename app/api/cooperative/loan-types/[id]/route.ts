import { NextResponse } from "next/server";
import { staffSubscriptionActive } from "@/lib/staff-permissions";
import { staffOwner } from "@/lib/staff-owner";
import { recordAdminEvent } from "@/lib/console/server";
import { createAdminClient } from "@/lib/supabase/server";
import { lendingRuleInput, ownerRuleFields } from "@/lib/lending-rules";
export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const actor = await staffOwner();
  if (!actor || !staffSubscriptionActive(actor.organization))
    return NextResponse.json(
      { error: "An owner with an active Standard or Premium plan is required" },
      { status: 403 },
    );
  const { id } = await params;
  const body = await request.json().catch(() => null);
  const p = lendingRuleInput.safeParse(body);
  if (!p.success)
    return NextResponse.json(
      { error: p.error.issues[0].message },
      { status: 400 },
    );
  const query = createAdminClient()
    .from("loan_types")
    .update({ ...p.data, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("organization_id", actor.organizationId);
  if (body.updated_at !== undefined) {
    if (body.updated_at === null) query.is("updated_at", null);
    else query.eq("updated_at", body.updated_at);
  }
  const { data, error } = await query.select(ownerRuleFields).maybeSingle();
  if (error)
    return NextResponse.json(
      { error: "Lending rules could not be saved" },
      { status: 503 },
    );
  if (!data)
    return NextResponse.json(
      {
        error:
          "These terms have changed or are unavailable. Refresh before editing.",
      },
      { status: 409 },
    );
  await recordAdminEvent(request, actor, "loan.product_updated", "success", {
    id,
  });
  return NextResponse.json({ loanType: data });
}
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const actor = await staffOwner();
  if (!actor || !staffSubscriptionActive(actor.organization))
    return NextResponse.json(
      { error: "An owner with an active Standard or Premium plan is required" },
      { status: 403 },
    );
  const { id } = await params;
  const body = await request.json().catch(() => null);
  const query = createAdminClient()
    .from("loan_types")
    .update({ status: "inactive", updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("status", "active")
    .eq("organization_id", actor.organizationId);
  if (body?.updated_at !== undefined) {
    if (body.updated_at === null) query.is("updated_at", null);
    else query.eq("updated_at", body.updated_at);
  }
  const { data, error } = await query.select("id").maybeSingle();
  if (error || !data)
    return NextResponse.json(
      { error: "Lending rule could not be archived" },
      { status: 409 },
    );
  await recordAdminEvent(request, actor, "loan.product_archived", "success", {
    id,
  });
  return NextResponse.json({
    success: true,
    message: "Rule archived. Loan history retained.",
  });
}
