import { NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"
import { getMemberSession } from "@/lib/member-auth"

export const dynamic = "force-dynamic"

export async function GET() {
  console.log("[v0] ========== MEMBER LOANS API START ==========")
  
  try {
    const session = await getMemberSession()
    console.log("[v0] Session:", session ? `Found (memberId: ${session.memberId})` : "NOT FOUND")

    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const supabase = createAdminClient()

    // Get member
    const { data: member, error: memberError } = await supabase
      .from("members")
      .select("*")
      .eq("id", session.memberId)
      .single()
    
    if (memberError) {
      console.error("[v0] Member fetch error:", memberError)
    }
    console.log("[v0] Member found:", member?.full_name)

    // Get organization
    const { data: organization, error: orgError } = await supabase
      .from("organizations")
      .select("*")
      .eq("id", session.cooperativeId)
      .single()
    
    if (orgError) {
      console.error("[v0] Organization fetch error:", orgError)
    }

    // Get loans - use created_at as fallback for ordering
    const { data: loans, error: loansError } = await supabase
      .from("loans")
      .select("*, loan_types(name, interest_rate, code)")
      .eq("member_id", session.memberId)
      .order("application_date", { ascending: false })

    if (loansError) {
      console.error("[v0] Loans fetch error:", loansError)
    }
    
    console.log("[v0] Loans found:", loans?.length || 0)
    if (loans && loans.length > 0) {
      console.log("[v0] First loan:", {
        id: loans[0].id,
        status: loans[0].status,
        amount: loans[0].loan_amount,
        created: loans[0].created_at
      })
    }

    console.log("[v0] ========== MEMBER LOANS API END ==========")
    
    return NextResponse.json({
      member,
      organization,
      loans: loans || [],
    })
  } catch (error) {
    console.error("[v0] Loans API error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
