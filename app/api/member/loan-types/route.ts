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

    const { data: loanTypes } = await supabase
      .from("loan_types")
      .select("*")
      .eq("organization_id", session.organizationId)
      .eq("status", "active")
      .order("name")

    return NextResponse.json({
      loanTypes: loanTypes || [],
    })
  } catch (error) {
    console.error("Loan types API error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
