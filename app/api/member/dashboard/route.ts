import { NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"
import { getMemberSession } from "@/lib/member-auth"

export async function GET() {
  try {
    const session = await getMemberSession()

    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const supabase = createAdminClient()

    // Get member with organization
    const { data: member, error: memberError } = await supabase
      .from("members")
      .select("*")
      .eq("id", session.memberId)
      .single()

    if (memberError || !member) {
      return NextResponse.json({ error: "Member not found" }, { status: 404 })
    }

    // Check if profile is complete - require essential fields
    const isProfileComplete = !!(
      member.date_of_birth &&
      member.address &&
      member.bank_account_number &&
      member.bank_account_name &&
      member.bank_code
    )

    if (!isProfileComplete) {
      return NextResponse.json({ 
        requireProfileCompletion: true,
        message: "Please complete your profile to access your dashboard"
      })
    }

    // Get organization
    const { data: organization } = await supabase
      .from("organizations")
      .select("*")
      .eq("id", session.organizationId)
      .maybeSingle()

    if (!organization) {
      return NextResponse.json({ error: "Organization not found" }, { status: 404 })
    }

    // Fetch all data in parallel - including savings enrollments and contributions
    const [walletResult, loansResult, applicationsResult, servicesResult, savingsEnrollmentsResult, savingsContributionsResult] = await Promise.all([
      supabase.from("member_wallets").select("*").eq("member_id", member.id).maybeSingle(),
      supabase
        .from("loans")
        .select("*, loan_types(name, interest_rate)")
        .eq("member_id", member.id)
        .order("application_date", { ascending: false })
        .limit(5),
      supabase
        .from("service_applications")
        .select("*, cooperative_services(service_name, category)")
        .eq("member_id", member.id)
        .order("created_at", { ascending: false })
        .limit(5),
      supabase
        .from("cooperative_services")
        .select("*")
        .eq("organization_id", session.organizationId)
        .eq("status", "active")
        .limit(6),
      // Fetch member's savings program enrollments
      supabase
        .from("member_program_enrollments")
        .select(`
          *,
          savings_programs (
            id,
            program_name,
            program_type,
            interest_rate,
            interest_period
          )
        `)
        .eq("member_id", member.id)
        .eq("enrollment_status", "active")
        .order("created_at", { ascending: false }),
      // Fetch recent savings contributions
      supabase
        .from("savings_contributions")
        .select(`
          *,
          member_program_enrollments (
            savings_programs (program_name)
          )
        `)
        .eq("member_id", member.id)
        .eq("status", "completed")
        .order("created_at", { ascending: false })
        .limit(10),
    ])

    // Create wallet if doesn't exist
    let wallet = walletResult.data
    if (!wallet) {
      const { data: newWallet } = await supabase
        .from("member_wallets")
        .insert({
          member_id: member.id,
          organization_id: session.organizationId,
          balance: 0,
          total_deposits: 0,
          total_withdrawals: 0,
        })
        .select()
        .single()
      wallet = newWallet
    }

    // Calculate total savings from enrollments
    const savingsEnrollments = savingsEnrollmentsResult.data || []
    const totalSavings = savingsEnrollments.reduce(
      (sum: number, enrollment: any) => sum + (enrollment.enrolled_amount || 0),
      0
    )

    // Get savings contributions
    const savingsContributions = savingsContributionsResult.data || []

    return NextResponse.json({
      member,
      organization,
      wallet,
      loans: loansResult.data || [],
      applications: applicationsResult.data || [],
      services: servicesResult.data || [],
      // Include savings data for display
      savingsEnrollments,
      savingsContributions,
      totalSavings,
      activeSavingsCount: savingsEnrollments.length,
    })
  } catch (error) {
    console.error("Dashboard error:", error)
    return NextResponse.json({ error: "Failed to load dashboard" }, { status: 500 })
  }
}
