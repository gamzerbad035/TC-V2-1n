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

    // Fetch wallet transactions
    const { data: walletTransactions, error: walletError } = await supabase
      .from("wallet_transactions")
      .select("*")
      .eq("member_id", session.memberId)
      .order("created_at", { ascending: false })
      .limit(50)

    // Fetch savings transactions
    const { data: savingsTransactions, error: savingsError } = await supabase
      .from("savings_transactions")
      .select(`
        *,
        savings_plans (
          name
        )
      `)
      .eq("member_id", session.memberId)
      .order("created_at", { ascending: false })
      .limit(50)

    // Fetch general transactions
    const { data: generalTransactions, error: generalError } = await supabase
      .from("transactions")
      .select("*")
      .eq("member_id", session.memberId)
      .order("created_at", { ascending: false })
      .limit(50)

    if (walletError || savingsError || generalError) {
      console.error("Transactions fetch error:", walletError || savingsError || generalError)
    }

    // Combine and sort all transactions
    const allTransactions = [
      ...(walletTransactions || []).map((t) => ({
        ...t,
        source_type: "wallet",
      })),
      ...(savingsTransactions || []).map((t) => ({
        ...t,
        source_type: "savings",
        description: t.description || `${t.transaction_type} - ${t.savings_plans?.name || "Savings Plan"}`,
      })),
      ...(generalTransactions || []).map((t) => ({
        ...t,
        source_type: "general",
      })),
    ]
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .slice(0, 100)

    return NextResponse.json({ transactions: allTransactions })
  } catch (error) {
    console.error("Transactions fetch error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
