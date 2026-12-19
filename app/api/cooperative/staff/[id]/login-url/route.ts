import { staffSubscriptionActive } from "@/lib/staff-permissions";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { staffOwner } from "@/lib/staff-owner";
import {
  staffInvitationLink,
  deliverStaffInvitation,
} from "@/lib/staff-invitation";
import { allowAuthRequest } from "@/lib/auth-actions";
import { recordAdminEvent } from "@/lib/console/server";
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const actor = await staffOwner();
    if (!actor || !staffSubscriptionActive(actor.organization))
      return NextResponse.json(
        { error: "Cooperative owner required." },
        { status: 403 },
      );
    const { id } = await params;
    if (
      !(await allowAuthRequest(`staff-invite:${actor.organizationId}:${id}`, 3))
    )
      return NextResponse.json(
        { error: "Please wait before requesting another setup email." },
        { status: 429 },
      );
    const { data: staff, error } = await createAdminClient()
      .from("cooperative_users")
      .select("id,email,user_id,status,role,is_primary_admin,permissions")
      .eq("id", id)
      .eq("organization_id", actor.organizationId)
      .maybeSingle();
    if (error) throw error;
    if (
      !staff ||
      staff.status !== "active" ||
      staff.is_primary_admin ||
      staff.permissions?.retired
    )
      return NextResponse.json(
        {
          error:
            "Activate this staff account before sending setup instructions.",
        },
        { status: 409 },
      );
    const link = await staffInvitationLink(staff.email);
    if (staff.user_id && link.userId !== staff.user_id)
      throw Error("Identity mismatch");
    if (!staff.user_id) {
      // Repair legacy member-linked staff records without borrowing the member's password.
      const { data: bound, error: bindingError } = await createAdminClient()
        .from("cooperative_users")
        .update({
          user_id: link.userId,
          permissions: {
            ...(staff.permissions || {}),
            session_version: crypto.randomUUID(),
          },
          updated_at: new Date().toISOString(),
        })
        .eq("id", id)
        .eq("organization_id", actor.organizationId)
        .eq("status", "active")
        .is("user_id", null)
        .select("id")
        .maybeSingle();
      if (bindingError || !bound)
        throw Error("Staff identity changed. Please retry.");
    }
    const sent = await deliverStaffInvitation(staff.email, link, {
      organizationId: actor.organizationId,
      role: staff.role,
      duties: staff.permissions?.duties,
    });
    if (!sent) throw Error("Delivery failed");
    await recordAdminEvent(
      request,
      actor,
      "staff.setup_email_sent",
      "success",
      { staffId: id },
    );
    return NextResponse.json({
      success: true,
      message: "Setup email sent. No password or one-time token is shown here.",
    });
  } catch {
    return NextResponse.json(
      { error: "Setup email could not be delivered. Please retry later." },
      { status: 503 },
    );
  }
}
