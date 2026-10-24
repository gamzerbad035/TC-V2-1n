import { createAdminClient } from "@/lib/supabase/server";
import { staffOwner } from "@/lib/staff-owner";
import { PUT as saveService } from "../route";
import { NextResponse } from "next/server";
export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Enter valid service details." },
      { status: 400 },
    );
  }
  return saveService(
    new Request(request.url, {
      method: "PUT",
      headers: request.headers,
      body: JSON.stringify({ ...body, serviceId: id }),
    }),
  );
}
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const actor = await staffOwner();
    if (!actor)
      return NextResponse.json(
        { error: "Cooperative owner required" },
        { status: 403 },
      );
    const { id } = await params;
    // Archive offers so existing applications and their history remain available.
    const { data, error } = await createAdminClient()
      .from("cooperative_services")
      .update({ status: "inactive", updated_at: new Date().toISOString() })
      .eq("id", id)
      .eq("organization_id", actor.organizationId)
      .select("id")
      .maybeSingle();
    if (error) throw error;
    if (!data)
      return NextResponse.json(
        { error: "Service not found." },
        { status: 404 },
      );
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json(
      { error: "Service could not be archived. Please retry." },
      { status: 503 },
    );
  }
}
