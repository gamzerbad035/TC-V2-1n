import { NextResponse } from "next/server";
import { cooperativeActor, recordAdminEvent } from "@/lib/console/server";
import { createAdminClient } from "@/lib/supabase/server";
import { loanProductInput } from "@/lib/cooperative-products";
export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const actor = await cooperativeActor();
  if (!actor)
    return NextResponse.json(
      { error: "Administrator required" },
      { status: 403 },
    );
  const { id } = await params;
  const p = loanProductInput.safeParse(await request.json());
  if (!p.success)
    return NextResponse.json(
      { error: p.error.issues[0].message },
      { status: 400 },
    );
  const { data, error } = await createAdminClient()
    .from("loan_types")
    .update({ ...p.data, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("organization_id", actor.organizationId)
    .select()
    .maybeSingle();
  if (error)
    return NextResponse.json(
      { error: "Loan product could not be saved" },
      { status: 503 },
    );
  if (!data)
    return NextResponse.json({ error: "Product not found" }, { status: 404 });
  await recordAdminEvent(request, actor, "loan.product_updated", "success", {
    id,
  });
  return NextResponse.json({ loanType: data });
}
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const actor = await cooperativeActor();
  if (!actor)
    return NextResponse.json(
      { error: "Administrator required" },
      { status: 403 },
    );
  const { id } = await params;
  const { data, error } = await createAdminClient()
    .from("loan_types")
    .update({ status: "inactive", updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("organization_id", actor.organizationId)
    .select("id")
    .maybeSingle();
  if (error || !data)
    return NextResponse.json(
      { error: "Product could not be archived" },
      { status: 409 },
    );
  await recordAdminEvent(request, actor, "loan.product_archived", "success", {
    id,
  });
  return NextResponse.json({
    success: true,
    message: "Product archived; loan history retained",
  });
}
