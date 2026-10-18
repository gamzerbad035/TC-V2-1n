import { NextResponse } from "next/server";
import { cooperativeActor, recordAdminEvent } from "@/lib/console/server";
import { createAdminClient } from "@/lib/supabase/server";
import { loanProductInput } from "@/lib/cooperative-products";
export async function GET() {
  const actor = await cooperativeActor();
  if (!actor)
    return NextResponse.json(
      { error: "Administrator required" },
      { status: 403 },
    );
  const { data, error } = await createAdminClient()
    .from("loan_types")
    .select("*")
    .eq("organization_id", actor.organizationId)
    .order("created_at", { ascending: false });
  return error
    ? NextResponse.json(
        { error: "Loan products unavailable. Please retry." },
        { status: 503 },
      )
    : NextResponse.json({ loanTypes: data || [] });
}
export async function POST(request: Request) {
  const actor = await cooperativeActor();
  if (!actor)
    return NextResponse.json(
      { error: "Administrator required" },
      { status: 403 },
    );
  const p = loanProductInput.safeParse(await request.json());
  if (!p.success)
    return NextResponse.json(
      { error: p.error.issues[0].message },
      { status: 400 },
    );
  const { data, error } = await createAdminClient()
    .from("loan_types")
    .insert({ ...p.data, organization_id: actor.organizationId })
    .select()
    .single();
  if (error)
    return NextResponse.json(
      { error: "Loan product could not be saved" },
      { status: 503 },
    );
  await recordAdminEvent(request, actor, "loan.product_created", "success", {
    id: data.id,
  });
  return NextResponse.json({ loanType: data });
}
