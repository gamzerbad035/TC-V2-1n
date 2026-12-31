import { hasSameRequestOrigin } from "@/lib/request-origin";
import { cooperativeActor } from "@/lib/console/server";
import { staffOwner } from "@/lib/staff-owner";
import { publicMember } from "@/lib/public-member";
import { memberWalletSnapshot } from "@/lib/cooperative-wallet-snapshot";
import { memberSavingsSnapshot } from "@/lib/member-savings-snapshot";
import { programmeMode } from "@/lib/programme-mode";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { createClient } from "@/lib/supabase/server";

// GET handler to fetch member details including savings
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const supabase = await createClient();
    const adminClient = createAdminClient();

    // Verify admin is logged in
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Get admin's organization
    const { data: admin } = await adminClient
      .from("organization_admins")
      .select("organization_id")
      .eq("user_id", user.id)
      .single();

    if (!admin) {
      return NextResponse.json({ error: "Not an admin" }, { status: 403 });
    }

    // Fetch member with organization validation
    const { data: member, error: memberError } = await adminClient
      .from("members")
      .select("*")
      .eq("id", id)
      .eq("organization_id", admin.organization_id)
      .single();

    if (memberError || !member) {
      return NextResponse.json({ error: "Member not found" }, { status: 404 });
    }

    // Fetch member's savings enrollments
    const { data: savingsEnrollments, error: enrollmentError } =
      await adminClient
        .from("member_program_enrollments")
        .select(
          `
        *,
        savings_programs (
          id,
          program_name,
          program_type,
          interest_rate,
          interest_period,
          lock_in_period_days
        )
      `,
        )
        .eq("member_id", id)
        .eq("organization_id", admin.organization_id)
        .eq("financial_mode", await programmeMode(admin.organization_id))
        .order("created_at", { ascending: false });

    // Fetch member's savings contributions
    const { data: savingsContributions, error: contributionError } =
      await adminClient
        .from("savings_contributions")
        .select(
          `
        *,
        member_program_enrollments (
          savings_programs (program_name)
        )
      `,
        )
        .eq("member_id", id)
        .eq("organization_id", admin.organization_id)
        .eq("financial_mode", await programmeMode(admin.organization_id))
        .order("created_at", { ascending: false })
        .limit(20);

    if (enrollmentError || contributionError)
      throw Error("Member savings history unavailable");
    const { wallet } = await memberWalletSnapshot(admin.organization_id, id);
    const personal = await memberSavingsSnapshot(
      admin.organization_id,
      id,
      "",
      0,
      500,
    );
    const totalSavings =
      (savingsEnrollments || []).reduce(
        (sum: number, e: any) => sum + Number(e.enrolled_amount || 0),
        0,
      ) + personal.plans.reduce((sum, p) => sum + Number(p.current_amount), 0);
    return NextResponse.json({
      member: publicMember(member),
      personalSavings: personal.plans,
      wallet,
      savingsEnrollments: savingsEnrollments || [],
      savingsContributions: savingsContributions || [],
      totalSavings,
      activeSavingsCount: (savingsEnrollments || []).filter(
        (e: any) => e.enrollment_status === "active",
      ).length,
    });
  } catch (error: any) {
    console.error("[v0] Error fetching member details:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}

export async function PUT() {
  return NextResponse.json(
    { error: "Saved member details are read-only." },
    { status: 403 },
  );
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const fail = (error: string, status: number, canArchive = false) =>
    NextResponse.json({ error, canArchive }, { status });
  try {
    const { id } = await params;
    const body = await request.json();
    const actor = await staffOwner();
    if (
      !actor ||
      actor.organizationId !== body?.organizationId ||
      !request.headers.get("origin") ||
      !hasSameRequestOrigin(request)
    )
      return fail("Only the cooperative owner can remove a member.", 403);
    if (body.archive !== undefined && typeof body.archive !== "boolean")
      return fail("Invalid action.", 400);
    const archive = body.archive === true;
    const { data, error } = await createAdminClient().rpc(
      "remove_unused_member",
      {
        p_org: actor.organizationId,
        p_member: id,
        p_owner: actor.userId,
        p_archive: archive,
      },
    );
    if (error) throw error;
    if (data === "denied") return fail("Owner access required.", 403);
    if (data === "missing")
      return fail("Member not found. Refresh the directory.", 404);
    if (data === "open")
      return fail(
        "Resolve any wallet balance, outstanding loan or linked deposit account before removing this member.",
        409,
      );
    if (data === "history" || data === "checkout")
      return fail(
        data === "checkout"
          ? "This member has a checkout record. It must be retained even if payment was never completed."
          : "This member has linked records that must be retained.",
        409,
        true,
      );
    if (data !== (archive ? "archived" : "deleted"))
      throw Error("Unconfirmed removal");
    return NextResponse.json({ success: true, result: data });
  } catch {
    return fail(
      "Could not confirm removal. Refresh the member directory before trying again.",
      503,
    );
  }
}
