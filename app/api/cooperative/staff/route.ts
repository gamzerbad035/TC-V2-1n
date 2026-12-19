import {
  validDuties,
  primaryRole,
  assignedDuties,
} from "@/lib/staff-permissions";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { staffOwner, staffSeatUsage } from "@/lib/staff-owner";
import {
  isStaffRole,
  staffSubscriptionActive,
  staffPlan,
} from "@/lib/staff-permissions";
import { normalizeEmail } from "@/lib/auth-input";
import {
  staffInvitationLink,
  deliverStaffInvitation,
} from "@/lib/staff-invitation";
import { recordAdminEvent } from "@/lib/console/server";
import { allowAuthRequest } from "@/lib/auth-actions";
const STAFF_FIELDS =
  "id,user_id,member_id,full_name,email,phone,role,status,is_primary_admin,last_login,created_at,permissions";
export async function GET() {
  try {
    const actor = await staffOwner();
    if (!actor || !staffSubscriptionActive(actor.organization))
      return NextResponse.json(
        { error: "Cooperative owner required." },
        { status: 403 },
      );
    const db = createAdminClient();
    const { data, error } = await db
      .from("cooperative_users")
      .select(STAFF_FIELDS)
      .eq("organization_id", actor.organizationId)
      .order("created_at", { ascending: false });
    if (error) throw error;
    return NextResponse.json({
      staff: (data || []).map(({ permissions, ...row }) => ({
        ...row,
        retired: Boolean(permissions?.retired),
        duties: assignedDuties(row.role, permissions?.duties),
      })),
      seats: await staffSeatUsage(
        actor.organizationId,
        actor.organization.subscription_plan,
      ),
    });
  } catch {
    return NextResponse.json(
      { error: "Staff accounts could not be loaded. Please retry." },
      { status: 503 },
    );
  }
}
export async function POST(request: Request) {
  try {
    const actor = await staffOwner();
    if (!actor)
      return NextResponse.json(
        { error: "Cooperative owner required." },
        { status: 403 },
      );
    if (!staffSubscriptionActive(actor.organization))
      return NextResponse.json(
        {
          error: "An active Standard or Premium subscription is required.",
          upgradeRequired: true,
        },
        { status: 403 },
      );
    if (!(await allowAuthRequest(`staff-create:${actor.organizationId}`, 20)))
      return NextResponse.json(
        { error: "Too many account requests. Try again later." },
        { status: 429 },
      );
    const body = await request.json();
    if (body.duties !== undefined) {
      if (!validDuties(body.duties))
        return NextResponse.json(
          { error: "Select valid staff responsibilities." },
          { status: 400 },
        );
      body.role = primaryRole(body.duties);
    }
    const email = normalizeEmail(body.email);
    if (
      !email ||
      typeof body.full_name !== "string" ||
      !body.full_name.trim() ||
      body.full_name.length > 150 ||
      !isStaffRole(body.role) ||
      (body.phone &&
        (typeof body.phone !== "string" ||
          !/^[+\d ()-]{7,25}$/.test(body.phone))) ||
      (body.organization_id && body.organization_id !== actor.organizationId)
    )
      return NextResponse.json(
        { error: "Enter valid staff details and a supported role." },
        { status: 400 },
      );
    const db = createAdminClient();
    const seats = await staffSeatUsage(
      actor.organizationId,
      actor.organization.subscription_plan,
    );
    if (seats.limit !== null && seats.used >= seats.limit)
      return NextResponse.json(
        {
          error:
            "Your staff seat limit has been reached. Upgrade or retire an unused staff account.",
        },
        { status: 409 },
      );
    if (body.member_id) {
      const { data: member, error } = await db
        .from("members")
        .select("id,email,status")
        .eq("id", body.member_id)
        .eq("organization_id", actor.organizationId)
        .maybeSingle();
      if (
        error ||
        !member ||
        normalizeEmail(member.email) !== email ||
        !["approved", "active"].includes(member.status)
      )
        return NextResponse.json(
          {
            error:
              "Choose an active member of this cooperative with the same email.",
          },
          { status: 400 },
        );
    }
    const { data: existing, error: lookupError } = await db
      .from("cooperative_users")
      .select("id")
      .eq("organization_id", actor.organizationId)
      .eq("email", email)
      .maybeSingle();
    if (lookupError) throw lookupError;
    if (existing)
      return NextResponse.json(
        {
          error:
            "This staff account already exists. Manage it from the staff list.",
        },
        { status: 409 },
      );
    const link = await staffInvitationLink(email);
    const { data: owner, error: ownerError } = await db
      .from("organization_admins")
      .select("user_id")
      .eq("user_id", link.userId)
      .eq("organization_id", actor.organizationId)
      .maybeSingle();
    if (ownerError) throw ownerError;
    if (owner)
      return NextResponse.json(
        {
          error:
            "This email already belongs to a cooperative owner. Use a separate staff account.",
        },
        { status: 409 },
      );
    const { data: row, error } = await db
      .from("cooperative_users")
      .insert({
        organization_id: actor.organizationId,
        user_id: link.userId,
        member_id: body.member_id || null,
        full_name: body.full_name.trim(),
        email,
        phone: body.phone?.trim() || null,
        role: body.role,
        status: "inactive",
        permissions: {
          duties: body.duties ?? [body.role],
          session_version: crypto.randomUUID(),
        },
      })
      .select(STAFF_FIELDS)
      .single();
    if (error)
      return NextResponse.json(
        { error: "Staff account could not be saved. Please retry." },
        { status: 409 },
      );
    // Count committed reservations, including inactive rows, before activation. Concurrent creates fail closed.
    const reserved = await staffSeatUsage(
      actor.organizationId,
      actor.organization.subscription_plan,
    );
    if (reserved.limit !== null && reserved.used > reserved.limit) {
      await db
        .from("cooperative_users")
        .delete()
        .eq("id", row.id)
        .eq("organization_id", actor.organizationId)
        .eq("status", "inactive");
      return NextResponse.json(
        {
          error:
            "Staff seat limit reached while creating this account. Please refresh.",
        },
        { status: 409 },
      );
    }
    const { data: staff, error: activationError } = await db
      .from("cooperative_users")
      .update({ status: "active", updated_at: new Date().toISOString() })
      .eq("id", row.id)
      .eq("organization_id", actor.organizationId)
      .select(STAFF_FIELDS)
      .single();
    if (activationError) throw activationError;
    const invitationSent = await deliverStaffInvitation(email, link, {
      organizationId: actor.organizationId,
      role: body.role,
      duties: body.duties,
    }).catch(() => false);
    await recordAdminEvent(request, actor, "staff.created", "success", {
      staffId: row.id,
      role: body.role,
      duties: body.duties ?? [body.role],
      invitationSent,
    });
    const { permissions, ...visibleStaff } = staff;
    return NextResponse.json({
      staff: visibleStaff,
      invitationSent,
      message: invitationSent
        ? "Staff account created. Setup email sent."
        : "Staff account created; setup email was not delivered. Use Send setup email to retry.",
    });
  } catch {
    return NextResponse.json(
      {
        error:
          "Staff account setup is unavailable. Refresh the staff list before retrying.",
      },
      { status: 503 },
    );
  }
}
