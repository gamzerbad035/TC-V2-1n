import { NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"
import { getStaffSession } from "@/lib/staff-auth"

export const dynamic = "force-dynamic"

export async function GET() {
  console.log("[v0] Members with obligations API called")
  
  try {
    const session = await getStaffSession()
    
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    if (session.role !== "loan_officer" && session.role !== "admin") {
      return NextResponse.json({ error: "Forbidden - Loan officer access required" }, { status: 403 })
    }

    const supabase = createAdminClient()

    // Fetch members with active loans or service applications
    const { data: members, error: membersError } = await supabase
      .from("members")
      .select(`
        id,
        full_name,
        member_id,
        email,
        phone,
        status
      `)
      .eq("organization_id", session.organizationId)
      .eq("status", "approved")

    if (membersError) {
      console.error("[v0] Members fetch error:", membersError)
      return NextResponse.json({ error: "Failed to fetch members" }, { status: 500 })
    }

    // Fetch loans for each member
    const { data: loans } = await supabase
      .from("loans")
      .select("*")
      .eq("organization_id", session.organizationId)
      .in("status", ["disbursed", "active", "approved"])

    // Fetch service applications for each member
    const { data: services } = await supabase
      .from("service_applications")
      .select("*")
      .eq("organization_id", session.organizationId)
      .in("status", ["pending", "approved", "in_progress"])

    // Combine data
    const membersWithObligations = members
      ?.map(member => ({
        ...member,
        loans: loans?.filter(l => l.member_id === member.id).map(l => ({
          id: l.id,
          loan_amount: l.loan_amount,
          outstanding_balance: l.outstanding_balance,
          status: l.status,
          payment_due_date: l.payment_due_date,
        })) || [],
        service_applications: services?.filter(s => s.member_id === member.id).map(s => ({
          id: s.id,
          service_name: s.service_name || "Service",
          amount: s.amount || 0,
          status: s.status,
        })) || [],
      }))
      .filter(m => m.loans.length > 0 || m.service_applications.length > 0) || []

    return NextResponse.json({
      members: membersWithObligations,
    })
  } catch (error) {
    console.error("[v0] Members obligations API error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
