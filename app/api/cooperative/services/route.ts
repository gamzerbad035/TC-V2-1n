import { createAdminClient } from "@/lib/supabase/server";
import { staffOwner } from "@/lib/staff-owner";
import { cooperativeServiceInput } from "@/lib/cooperative-service-input";
import { NextResponse } from "next/server";
export async function GET() {
  try {
    const actor = await staffOwner();
    if (!actor)
      return NextResponse.json(
        { error: "Cooperative owner required" },
        { status: 403 },
      );
    const { data, error } = await createAdminClient()
      .from("cooperative_services")
      .select("*")
      .eq("organization_id", actor.organizationId)
      .order("created_at", { ascending: false });
    if (error) throw error;
    return NextResponse.json(
      { services: data || [] },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch {
    return NextResponse.json(
      { error: "Services could not be loaded. Please retry." },
      { status: 503 },
    );
  }
}
export async function POST(request: Request) {
  return save(request);
}
export async function PUT(request: Request) {
  return save(request, true);
}
async function save(request: Request, update = false) {
  try {
    const actor = await staffOwner();
    if (!actor)
      return NextResponse.json(
        { error: "Cooperative owner required" },
        { status: 403 },
      );
    const body = await request.json();
    if (body.organizationId && body.organizationId !== actor.organizationId)
      return NextResponse.json(
        { error: "Cooperative does not match your account." },
        { status: 403 },
      );
    let fields;
    try {
      fields = cooperativeServiceInput(body);
    } catch (error) {
      return NextResponse.json(
        { error: (error as Error).message },
        { status: 400 },
      );
    }
    if (!update && !fields.service_name)
      return NextResponse.json(
        { error: "Service name is required." },
        { status: 400 },
      );
    if (update && !body.serviceId)
      return NextResponse.json(
        { error: "Service ID required." },
        { status: 400 },
      );
    const db = createAdminClient();
    const query = update
      ? db
          .from("cooperative_services")
          .update({ ...fields, updated_at: new Date().toISOString() })
          .eq("id", body.serviceId)
          .eq("organization_id", actor.organizationId)
      : db
          .from("cooperative_services")
          .insert({ ...fields, organization_id: actor.organizationId });
    const { data, error } = await query.select().maybeSingle();
    if (error) throw error;
    if (!data)
      return NextResponse.json(
        { error: "Service not found." },
        { status: 404 },
      );
    return NextResponse.json({ service: data });
  } catch {
    return NextResponse.json(
      { error: "Service could not be saved. Please retry." },
      { status: 503 },
    );
  }
}
