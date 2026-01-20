import { NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"
import { getStaffSession } from "@/lib/staff-auth"

export async function GET(request: Request) {
  try {
    const session = await getStaffSession()
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { searchParams } = new URL(request.url)
    const orgId = searchParams.get("orgId") || session.organizationId

    // Verify access to this organization
    if (orgId !== session.organizationId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 })
    }

    const adminClient = createAdminClient()

    // Get loan counts by status
    const { data: loans } = await adminClient.from("loans").select("status").eq("organization_id", orgId)

    const pendingLoans = loans?.filter((l) => l.status === "pending").length || 0
    const approvedLoans = loans?.filter((l) => l.status === "approved").length || 0
    const disbursedLoans = loans?.filter((l) => l.status === "disbursed" || l.status === "active").length || 0

    // Get pending service applications
    const { count: pendingServices } = await adminClient
      .from("service_applications")
      .select("*", { count: "exact", head: true })
      .eq("organization_id", orgId)
      .eq("status", "pending")

    // Get active members count
    const { count: totalMembers } = await adminClient
      .from("members")
      .select("*", { count: "exact", head: true })
      .eq("organization_id", orgId)
      .in("status", ["approved", "active"])

    // Get wallet balance
    const { data: wallet } = await adminClient
      .from("cooperative_wallets")
      .select("balance, total_loans_disbursed, total_repayments_received")
      .eq("organization_id", orgId)
      .single()

    return NextResponse.json({
      pendingLoans,
      approvedLoans,
      disbursedLoans,
      pendingServices: pendingServices || 0,
      totalMembers: totalMembers || 0,
      walletBalance: wallet?.balance || 0,
      totalDisbursed: wallet?.total_loans_disbursed || 0,
      totalRepaid: wallet?.total_repayments_received || 0,
    })
  } catch (error) {
    console.error("[v0] Dashboard stats error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
