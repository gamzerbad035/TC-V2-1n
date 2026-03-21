import { NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"
import { getStaffSession } from "@/lib/staff-auth"

export const dynamic = "force-dynamic"

export async function GET() {
  try {
    const session = await getStaffSession()
    
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    if (session.role !== "loan_officer" && session.role !== "admin") {
      return NextResponse.json({ error: "Forbidden - Loan officer access required" }, { status: 403 })
    }

    const supabase = createAdminClient()

    // Fetch cooperative wallet from correct table
    const { data: wallet, error: walletError } = await supabase
      .from("cooperative_wallets")
      .select("*")
      .eq("organization_id", session.organizationId)
      .single()

    if (walletError) {
      console.error("[v0] Wallet fetch error:", walletError)
      return NextResponse.json({ error: "Failed to fetch wallet" }, { status: 500 })
    }

    return NextResponse.json({
      wallet: wallet || null,
    })
  } catch (error) {
    console.error("[v0] Cooperative wallet API error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
