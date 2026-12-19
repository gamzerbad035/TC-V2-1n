import {
  validDuties,
  primaryRole,
  assignedDuties,
} from "@/lib/staff-permissions";
import { staffSeatUsage } from "@/lib/staff-seats";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { staffOwner } from "@/lib/staff-owner";
import { isStaffRole, staffSubscriptionActive } from "@/lib/staff-permissions";
import { recordAdminEvent } from "@/lib/console/server";
const fields =
  "id,user_id,member_id,full_name,email,phone,role,status,is_primary_admin,last_login,created_at";
export async function PATCH(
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
    const body = await request.json();
    if (body.duties !== undefined) {
      if (!validDuties(body.duties))
        return NextResponse.json(
          { error: "Select valid staff responsibilities." },
          { status: 400 },
        );
      body.role = primaryRole(body.duties);
    }
    if (
      (body.role !== undefined && !isStaffRole(body.role)) ||
      (body.status !== undefined &&
        !["active", "suspended", "inactive"].includes(body.status)) ||
      (!body.role && !body.status)
    )
      return NextResponse.json(
        { error: "Choose a valid role or account status." },
        { status: 400 },
      );
    const db = createAdminClient();
    const { data: staff, error: readError } = await db
      .from("cooperative_users")
      .select("id,user_id,is_primary_admin,permissions,role,status")
      .eq("id", id)
      .eq("organization_id", actor.organizationId)
      .maybeSingle();
    if (readError) throw readError;
    if (!staff)
      return NextResponse.json(
        { error: "Staff account not found." },
        { status: 404 },
      );
    if (staff.permissions?.retired)
      return NextResponse.json(
        {
          error:
            "Retired staff accounts cannot be reactivated. Contact support if this was unintended.",
        },
        { status: 409 },
      );
    const { data: owner, error: ownerError } = staff.user_id
      ? await db
          .from("organization_admins")
          .select("user_id")
          .eq("organization_id", actor.organizationId)
          .eq("user_id", staff.user_id)
          .maybeSingle()
      : { data: null, error: null };
    if (ownerError) throw ownerError;
    if (staff.is_primary_admin || owner || staff.user_id === actor.userId)
      return NextResponse.json(
        { error: "Owner accounts cannot be changed through staff management." },
        { status: 403 },
      );
    if (
      (body.role || body.status === "active") &&
      !staffSubscriptionActive(actor.organization)
    )
      return NextResponse.json(
        {
          error: "Upgrade your subscription to enable staff access.",
          upgradeRequired: true,
        },
        { status: 403 },
      );
    if (
      body.status === "active" &&
      !(
        await staffSeatUsage(
          actor.organizationId,
          actor.organization.subscription_plan,
        )
      ).allowedIds.includes(staff.id)
    )
      return NextResponse.json(
        {
          error:
            "This account is outside your plan’s allocated seats. Retire unused accounts or upgrade first.",
        },
        { status: 409 },
      );
    const { data, error } = await db
      .from("cooperative_users")
      .update({
        ...(body.role ? { role: body.role } : {}),
        ...(body.status ? { status: body.status } : {}),
        permissions: {
          ...(staff.permissions || {}),
          ...(body.role ? { duties: body.duties ?? [body.role] } : {}),
          session_version: crypto.randomUUID(),
        },
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .eq("organization_id", actor.organizationId)
      .select(fields)
      .single();
    if (error) throw error;
    await recordAdminEvent(request, actor, "staff.access_updated", "success", {
      staffId: id,
      previousRole: staff.role,
      previousDuties: assignedDuties(staff.role, staff.permissions?.duties),
      duties:
        body.duties ??
        (body.role
          ? [body.role]
          : assignedDuties(staff.role, staff.permissions?.duties)),
      role: data.role,
      status: data.status,
    });
    return NextResponse.json({
      staff: data,
      message: "Staff access updated. Previous sessions have been revoked.",
    });
  } catch {
    return NextResponse.json(
      { error: "Staff access could not be updated. Please retry." },
      { status: 503 },
    );
  }
}
export async function DELETE(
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
    const db = createAdminClient();
    const { data: staff, error } = await db
      .from("cooperative_users")
      .select("id,status,user_id,is_primary_admin")
      .eq("id", id)
      .eq("organization_id", actor.organizationId)
      .maybeSingle();
    if (error) throw error;
    if (!staff)
      return NextResponse.json(
        { error: "Staff account not found." },
        { status: 404 },
      );
    const { data: owner, error: ownerError } = staff.user_id
      ? await db
          .from("organization_admins")
          .select("user_id")
          .eq("organization_id", actor.organizationId)
          .eq("user_id", staff.user_id)
          .maybeSingle()
      : { data: null, error: null };
    if (ownerError) throw ownerError;
    if (
      staff.is_primary_admin ||
      owner ||
      staff.user_id === actor.userId ||
      staff.status === "active"
    )
      return NextResponse.json(
        {
          error:
            "Suspend the staff account before retiring it. Owner accounts are protected.",
        },
        { status: 409 },
      );
    // Keep the row and audit history. A retired identity occupies no licence seat and cannot authenticate.
    const { error: updateError } = await db
      .from("cooperative_users")
      .update({
        status: "inactive",
        permissions: { retired: true, session_version: crypto.randomUUID() },
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .eq("organization_id", actor.organizationId)
      .neq("status", "active");
    if (updateError) throw updateError;
    await recordAdminEvent(request, actor, "staff.retired", "success", {
      staffId: id,
    });
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json(
      { error: "Staff account could not be retired." },
      { status: 503 },
    );
  }
}
