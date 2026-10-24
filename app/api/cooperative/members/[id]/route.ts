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

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const body = await request.json();
    console.log("[v0] Member update request for ID:", id);
    console.log("[v0] Update body received:", {
      ...body,
      organizationId: body.organizationId,
    });

    const { organizationId, ...updateData } = body;

    if (!organizationId) {
      console.log("[v0] Missing organization ID");
      return NextResponse.json(
        { error: "Organization ID required" },
        { status: 400 },
      );
    }

    const supabase = await createAdminClient();

    // Update member
    const { data, error } = await supabase
      .from("members")
      .update({
        ...updateData,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .eq("organization_id", organizationId)
      .select()
      .single();

    if (error) {
      console.error("[v0] Database error updating member:", error);
      return NextResponse.json(
        { error: `Failed to update member: ${error.message}` },
        { status: 500 },
      );
    }

    console.log("[v0] Member updated successfully");
    return NextResponse.json({ success: true, member: data });
  } catch (error: any) {
    console.error("[v0] Member update exception:", error);
    return NextResponse.json(
      { error: `Internal server error: ${error.message}` },
      { status: 500 },
    );
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const { organizationId } = await request.json();

    if (!organizationId) {
      return NextResponse.json(
        { error: "Organization ID required" },
        { status: 400 },
      );
    }

    const supabase = createAdminClient();

    // Delete member's related data first
    await supabase.from("member_wallets").delete().eq("member_id", id);
    await supabase.from("member_pins").delete().eq("member_id", id);

    // Delete member
    const { error } = await supabase
      .from("members")
      .delete()
      .eq("id", id)
      .eq("organization_id", organizationId);

    if (error) {
      console.error("[Member Delete] Error:", error);
      return NextResponse.json(
        { error: "Failed to delete member" },
        { status: 500 },
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[Member Delete] Error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}
