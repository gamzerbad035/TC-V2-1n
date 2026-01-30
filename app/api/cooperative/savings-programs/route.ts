import { NextRequest, NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"

export async function GET(req: NextRequest) {
  try {
    const supabase = await createClient()

    // Get authenticated user
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Get organization admin
    const { data: orgAdmin, error: orgAdminError } = await supabase
      .from("organization_admins")
      .select("organization_id")
      .eq("user_id", user.id)
      .single()

    if (orgAdminError || !orgAdmin) {
      return NextResponse.json({ error: "Not authorized" }, { status: 403 })
    }

    // Get all savings programs for this organization
    const { data: programs, error: programsError } = await supabase
      .from("cooperative_savings_programs")
      .select(`
        *,
        enrollments:member_savings_enrollments(count)
      `)
      .eq("organization_id", orgAdmin.organization_id)
      .order("created_at", { ascending: false })

    if (programsError) {
      console.error("[v0] Error fetching programs:", programsError)
      return NextResponse.json({ error: "Failed to fetch programs" }, { status: 500 })
    }

    // Get enrollment counts and total balances for each program
    const programsWithStats = await Promise.all(
      (programs || []).map(async (program) => {
        const { data: enrollments } = await supabase
          .from("member_savings_enrollments")
          .select("current_balance, status")
          .eq("program_id", program.id)

        const activeEnrollments = enrollments?.filter((e) => e.status === "active").length || 0
        const totalBalance = enrollments?.reduce((sum, e) => sum + Number(e.current_balance || 0), 0) || 0

        return {
          ...program,
          active_enrollments: activeEnrollments,
          total_balance: totalBalance,
        }
      })
    )

    return NextResponse.json({
      programs: programsWithStats,
      success: true,
    })
  } catch (error) {
    console.error("[v0] Savings programs API error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient()

    // Get authenticated user
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Get organization admin
    const { data: orgAdmin, error: orgAdminError } = await supabase
      .from("organization_admins")
      .select("organization_id")
      .eq("user_id", user.id)
      .single()

    if (orgAdminError || !orgAdmin) {
      return NextResponse.json({ error: "Not authorized" }, { status: 403 })
    }

    const body = await req.json()
    const {
      program_name,
      description,
      program_type,
      min_contribution,
      max_contribution,
      target_amount,
      interest_rate,
      contribution_frequency,
      duration_months,
      maturity_date,
      allow_early_withdrawal,
      withdrawal_penalty_percent,
      lock_until_maturity,
      requires_approval,
      max_participants,
      enrollment_deadline,
    } = body

    // Validation
    if (!program_name || !contribution_frequency) {
      return NextResponse.json({ error: "Program name and contribution frequency are required" }, { status: 400 })
    }

    if (min_contribution && min_contribution < 0) {
      return NextResponse.json({ error: "Minimum contribution cannot be negative" }, { status: 400 })
    }

    if (max_contribution && min_contribution && max_contribution < min_contribution) {
      return NextResponse.json(
        { error: "Maximum contribution cannot be less than minimum contribution" },
        { status: 400 }
      )
    }

    // Create the savings program
    const { data: program, error: programError } = await supabase
      .from("cooperative_savings_programs")
      .insert({
        organization_id: orgAdmin.organization_id,
        program_name,
        description,
        program_type: program_type || "voluntary",
        min_contribution: min_contribution || 0,
        max_contribution,
        target_amount,
        interest_rate: interest_rate || 0,
        contribution_frequency,
        duration_months,
        maturity_date,
        allow_early_withdrawal: allow_early_withdrawal || false,
        withdrawal_penalty_percent: withdrawal_penalty_percent || 0,
        lock_until_maturity: lock_until_maturity || false,
        requires_approval: requires_approval || false,
        max_participants,
        enrollment_deadline,
        status: "active",
        created_by: user.id,
      })
      .select()
      .single()

    if (programError) {
      console.error("[v0] Error creating program:", programError)
      return NextResponse.json({ error: "Failed to create savings program" }, { status: 500 })
    }

    return NextResponse.json({
      program,
      message: "Savings program created successfully",
      success: true,
    })
  } catch (error) {
    console.error("[v0] Savings programs API error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
