import { cooperativeEnrollmentHistory } from "@/lib/savings-enrollment-history";
import { createCooperativeClient } from "@/lib/cooperative-client";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

// GET - Fetch cooperative's savings program enrollments
export async function GET() {
  try {
    const supabase = await createCooperativeClient();
    const adminClient = createAdminClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Get organization admin
    const { data: orgAdmin } = await adminClient
      .from("organization_admins")
      .select("organization_id")
      .eq("user_id", user.id)
      .eq("organization_id", supabase.actor.organizationId)
      .eq("status", "active")
      .maybeSingle();

    if (!orgAdmin?.organization_id) {
      return NextResponse.json({ error: "Not authorized" }, { status: 403 });
    }

    const normalized = await cooperativeEnrollmentHistory(
      adminClient,
      supabase.actor.organizationId,
    );
    // Group by status
    const byStatus = {
      active: normalized.filter((e) => e.status === "active") || [],
      paused: normalized.filter((e) => e.status === "paused") || [],
      completed: normalized.filter((e) => e.status === "completed") || [],
      cancelled: normalized.filter((e) => e.status === "cancelled") || [],
    };

    return NextResponse.json({
      enrollments: normalized,
      byStatus,
      totalEnrollments: normalized.length,
      activeEnrollments: byStatus.active.length,
    });
  } catch (error) {
    console.error("Error in enrollments GET:", error);
    return NextResponse.json(
      { error: "Enrolment history could not be loaded. Please retry." },
      { status: 503 },
    );
  }
}

// POST - Create a new savings program
export async function POST(request: Request) {
  try {
    const supabase = await createCooperativeClient();
    const adminClient = createAdminClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Get organization admin
    const { data: orgAdmin } = await adminClient
      .from("organization_admins")
      .select("organization_id")
      .eq("user_id", user.id)
      .eq("organization_id", supabase.actor.organizationId)
      .eq("status", "active")
      .maybeSingle();

    if (!orgAdmin?.organization_id) {
      return NextResponse.json({ error: "Not authorized" }, { status: 403 });
    }

    const body = await request.json();
    const {
      name,
      description,
      targetAmount,
      minimumContribution,
      maximumMembers,
    } = body;

    if (!name || !targetAmount) {
      return NextResponse.json(
        { error: "Missing required fields" },
        { status: 400 },
      );
    }

    if (targetAmount <= 0) {
      return NextResponse.json(
        { error: "Target amount must be greater than 0" },
        { status: 400 },
      );
    }

    // Create savings program — column is program_name not name
    const { data: program, error: programError } = await adminClient
      .from("savings_programs")
      .insert({
        organization_id: orgAdmin.organization_id,
        program_name: name.trim(),
        program_type: "flexible",
        total_contributions_target: Number(targetAmount),
        description: description?.trim() || "",
        minimum_contribution: minimumContribution || 0,
        max_participants: maximumMembers || null,
        is_active: true,
        enrollment_open: true,
        created_by: user.id,
        total_contributions_actual: 0,
      })
      .select()
      .single();

    if (programError) {
      console.error("Program creation error:", programError);
      return NextResponse.json(
        { error: "Failed to create program" },
        { status: 500 },
      );
    }

    return NextResponse.json({
      success: true,
      program,
      message: "Savings program created successfully",
    });
  } catch (error) {
    console.error("Error in enrollments POST:", error);
    return NextResponse.json(
      { error: "Failed to create program" },
      { status: 500 },
    );
  }
}
