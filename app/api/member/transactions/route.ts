import { type NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"
import { getMemberSession } from "@/lib/member-auth"

export async function GET(request: NextRequest) {
  try {
    const session = await getMemberSession()

    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const supabase = createAdminClient()

    const { data: transactions, error } = await supabase
      .from("transactions")
      .select("*")
      .eq("member_id", session.memberId)
      .order("created_at", { ascending: false })
      .limit(100)

    if (error) {
      console.error("Transactions fetch error:", error)
      return NextResponse.json({ error: "Failed to fetch transactions" }, { status: 500 })
    }

    return NextResponse.json({ transactions })
  } catch (error) {
    console.error("Transactions fetch error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
