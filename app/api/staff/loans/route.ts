import { NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"
import { getStaffSession } from "@/lib/staff-auth"

export const dynamic = "force-dynamic"

export async function GET() {
  console.log("[v0] Staff loans API called")
  
  try {
    const session = await getStaffSession()
    
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Only allow loan officers and admins
    if (session.role !== "loan_officer" && session.role !== "admin") {
      return NextResponse.json({ error: "Forbidden - Loan officer access required" }, { status: 403 })
    }

    const supabase = createAdminClient()

    // Fetch all loans for the organization
    const { data: loans, error: loansError } = await supabase
      .from("loans")
      .select(`
        *,
        members(id, full_name, email, phone, member_id),
        loan_types(name, code)
      `)
      .eq("organization_id", session.organizationId)
      .order("created_at", { ascending: false })

    if (loansError) {
      console.error("[v0] Loans fetch error:", loansError)
      return NextResponse.json({ error: "Failed to fetch loans" }, { status: 500 })
    }

    // Calculate stats
    const pendingLoans = loans?.filter(l => l.status === "pending").length || 0
    const activeLoans = loans?.filter(l => l.status === "disbursed" || l.status === "active").length || 0
    
    // Count overdue payments
    const now = new Date()
    const overduePayments = loans?.filter(l => {
      if (!l.payment_due_date || l.status === "completed" || l.status === "rejected") return false
      return new Date(l.payment_due_date) <= now && l.outstanding_balance > 0
    }).length || 0

    const totalDisbursed = loans?.reduce((sum, l) => {
      if (l.status === "disbursed" || l.status === "active" || l.status === "completed") {
        return sum + (Number(l.loan_amount) || 0)
      }
      return sum
    }, 0) || 0

    return NextResponse.json({
      loans: loans || [],
      stats: {
        pendingLoans,
        activeLoans,
        overduePayments,
        totalDisbursed,
      },
    })
  } catch (error) {
    console.error("[v0] Staff loans API error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
