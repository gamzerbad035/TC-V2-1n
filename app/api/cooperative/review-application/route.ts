import { staffOwner } from "@/lib/staff-owner";
import { NextResponse } from "next/server";
import { recordAdminEvent } from "@/lib/console/server";
import { createAdminClient } from "@/lib/supabase/server";
export async function POST(request: Request) {
  try {
    const actor = await staffOwner();
    if (!actor)
      return NextResponse.json(
        { error: "Cooperative administrator required" },
        { status: 401 },
      );
    const body = await request.json();
    if (
      !body ||
      !["approved", "rejected"].includes(body.status) ||
      !body.applicationId ||
      (body.organizationId && body.organizationId !== actor.organizationId)
    )
      return NextResponse.json(
        { error: "Valid application decision required" },
        { status: 400 },
      );
    if (
      body.status === "rejected" &&
      (typeof body.adminNotes !== "string" || !body.adminNotes.trim())
    )
      return NextResponse.json(
        { error: "Provide a reason for rejection." },
        { status: 400 },
      );
    const { data, error } = await createAdminClient()
      .from("service_applications")
      .update({
        status: body.status,
        admin_notes:
          typeof body.adminNotes === "string"
            ? body.adminNotes.slice(0, 2000)
            : null,
        reviewed_at: new Date().toISOString(),
        rejection_reason:
          body.status === "rejected"
            ? body.adminNotes?.trim().slice(0, 2000)
            : null,
        ...(body.status === "approved"
          ? { approved_at: new Date().toISOString() }
          : {}),
      })
      .eq("id", body.applicationId)
      .eq("organization_id", actor.organizationId)
      .eq("status", "pending")
      .select("*")
      .maybeSingle();
    if (error)
      return NextResponse.json(
        { error: "Application decision unavailable" },
        { status: 503 },
      );
    if (!data)
      return NextResponse.json(
        {
          error:
            "Application not found or already reviewed. Refresh to see its current status.",
        },
        { status: 409 },
      );
    await createAdminClient()
      .from("notifications")
      .insert({
        organization_id: actor.organizationId,
        member_id: data.member_id,
        notification_type: "service_application",
        title: "Service application " + body.status,
        message:
          body.status === "approved"
            ? "Your service application has been approved. Contact your cooperative for the next steps."
            : "Your service application was declined. View your applications for the review note.",
        related_entity_type: "service_application",
        related_entity_id: data.id,
        is_read: false,
      });
    await recordAdminEvent(
      request,
      actor,
      "service.application." + body.status,
      "success",
      { applicationId: data.id },
    );
    return NextResponse.json({ success: true, application: data });
  } catch {
    return NextResponse.json(
      { error: "Application review could not be completed" },
      { status: 503 },
    );
  }
}
