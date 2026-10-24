import { programmeTerms } from "@/lib/programme-terms";
import { recordAdminEvent } from "@/lib/console/server";
import { createCooperativeClient } from "@/lib/cooperative-client";
import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id: programId } = await params;
    const supabase = await createCooperativeClient();
    const body = await request.json();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Get the program to verify organization
    const { data: program } = await supabase
      .from("savings_programs")
      .select(
        "organization_id,enrollment_start_date,enrollment_end_date,maturity_date,contribution_frequency,auto_deduct_enabled,minimum_contribution,maximum_contribution",
      )
      .eq("id", programId)
      .single();

    if (!program) {
      return NextResponse.json({ error: "Program not found" }, { status: 404 });
    }

    // Verify user is admin of this organization
    const { data: admin } = await supabase
      .from("organization_admins")
      .select("*")
      .eq("organization_id", program.organization_id)
      .eq("user_id", user.id)
      .single();

    if (!admin) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    }

    delete body.id;
    delete body.organization_id;
    delete body.created_by;
    delete body.current_participants;
    delete body.total_contributions_actual;
    let dates;
    try {
      dates = programmeTerms(body, program);
    } catch (e) {
      return NextResponse.json(
        { error: e instanceof Error ? e.message : "Invalid programme dates" },
        { status: 400 },
      );
    }
    // Update the program
    const { data: updatedProgram, error } = await supabase
      .from("savings_programs")
      .update({ ...body, ...dates })
      .eq("id", programId)
      .select()
      .single();

    if (error) throw error;

    await recordAdminEvent(
      request,
      supabase.actor,
      "programme.updated",
      "success",
    );
    return NextResponse.json(updatedProgram);
  } catch (error) {
    console.error("Error updating savings program:", error);
    return NextResponse.json(
      { error: "Failed to update savings program" },
      { status: 500 },
    );
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id: programId } = await params;
    const supabase = await createCooperativeClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Get the program to verify organization
    const { data: program } = await supabase
      .from("savings_programs")
      .select("organization_id, current_participants")
      .eq("id", programId)
      .single();

    if (!program) {
      return NextResponse.json({ error: "Program not found" }, { status: 404 });
    }

    // Verify user is admin of this organization
    const { data: admin } = await supabase
      .from("organization_admins")
      .select("*")
      .eq("organization_id", program.organization_id)
      .eq("user_id", user.id)
      .single();

    if (!admin) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    }

    const { error: archiveError } = await supabase
      .from("savings_programs")
      .update({
        is_active: false,
        enrollment_open: false,
        updated_at: new Date().toISOString(),
      })
      .eq("id", programId);
    if (archiveError) throw archiveError;
    await recordAdminEvent(
      request,
      supabase.actor,
      "programme.archived",
      "success",
    );
    return NextResponse.json({
      success: true,
      message: "Program archived; financial history retained",
    });
  } catch (error: any) {
    console.error("Error deleting savings program:", error);
    return NextResponse.json(
      {
        error: "Failed to delete savings program",
        details: error.message || "Unknown error occurred",
      },
      { status: 500 },
    );
  }
}
