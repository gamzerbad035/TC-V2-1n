import { programmeTerms } from "@/lib/programme-terms";
import { programmeMetrics } from "@/lib/programme-mode";
import { recordAdminEvent } from "@/lib/console/server";
import { createCooperativeClient } from "@/lib/cooperative-client";
import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

export async function GET(request: Request) {
  try {
    const supabase = await createCooperativeClient();
    const { searchParams } = new URL(request.url);
    const orgId = searchParams.get("org_id");

    if (!orgId) {
      return NextResponse.json(
        { error: "Organization ID is required" },
        { status: 400 },
      );
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Verify user is admin of this organization
    const { data: admin } = await supabase
      .from("organization_admins")
      .select("*")
      .eq("organization_id", orgId)
      .eq("user_id", user.id)
      .single();

    if (!admin) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    }

    // Fetch all programs for this organization
    const { data: programs, error } = await supabase
      .from("savings_programs")
      .select("*")
      .eq("organization_id", orgId)
      .order("created_at", { ascending: false });

    if (error) throw error;

    return NextResponse.json(
      await programmeMetrics(supabase, orgId, programs || []),
    );
  } catch (error) {
    console.error("Error fetching savings programs:", error);
    return NextResponse.json(
      { error: "Failed to fetch savings programs" },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  try {
    const supabase = await createCooperativeClient();
    const body = await request.json();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Verify user is admin of this organization
    const { data: admin } = await supabase
      .from("organization_admins")
      .select("*")
      .eq("organization_id", body.organization_id)
      .eq("user_id", user.id)
      .single();

    if (!admin) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    }

    // Validate required fields
    if (!body.program_name || !body.organization_id) {
      return NextResponse.json(
        { error: "Program name and organization are required" },
        { status: 400 },
      );
    }

    if (
      !body.minimum_contribution ||
      isNaN(Number(body.minimum_contribution))
    ) {
      return NextResponse.json(
        { error: "Valid minimum contribution is required" },
        { status: 400 },
      );
    }

    // Prepare program data with proper null handling
    let dates;
    try {
      dates = programmeTerms(body);
    } catch (e) {
      return NextResponse.json(
        { error: e instanceof Error ? e.message : "Invalid programme dates" },
        { status: 400 },
      );
    }
    const programData = {
      ...dates,
      organization_id: body.organization_id,
      program_name: String(body.program_name).trim(),
      description: body.description ? String(body.description).trim() : null,
      program_type: String(body.program_type || "flexible"),
      minimum_contribution: Number(body.minimum_contribution),
      maximum_contribution: body.maximum_contribution
        ? Number(body.maximum_contribution)
        : null,
      interest_rate: body.interest_rate ? Number(body.interest_rate) : 0,
      interest_calculation_method: String(
        body.interest_calculation_method || "none",
      ),
      interest_period: String(body.interest_period || "monthly"),
      lock_in_period_days: body.lock_in_period_days
        ? Number(body.lock_in_period_days)
        : 0,
      program_duration_months: body.program_duration_months
        ? Number(body.program_duration_months)
        : null,
      maturity_date: dates.maturity_date ?? null,
      contribution_frequency: String(body.contribution_frequency || "flexible"),
      auto_deduct_enabled: Boolean(body.auto_deduct_enabled || false),
      max_participants: body.max_participants
        ? Number(body.max_participants)
        : null,
      current_participants: 0,
      is_active: body.is_active !== false,
      enrollment_open: body.enrollment_open !== false,
      created_by: user.id,
      total_contributions_actual: 0,
      total_contributions_target: body.maximum_contribution
        ? Number(body.maximum_contribution)
        : null,
    };

    // Create the program
    const { data: program, error } = await supabase
      .from("savings_programs")
      .insert(programData)
      .select()
      .single();

    if (error) {
      console.error("Supabase error creating program:", error);
      return NextResponse.json(
        { error: error.message || "Failed to create savings program" },
        { status: 500 },
      );
    }

    await recordAdminEvent(
      request,
      supabase.actor,
      "programme.created",
      "success",
    );
    return NextResponse.json(program);
  } catch (error) {
    console.error("Error creating savings program:", error);
    return NextResponse.json(
      { error: "Failed to create savings program" },
      { status: 500 },
    );
  }
}
