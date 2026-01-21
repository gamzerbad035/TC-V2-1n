import { NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"
import { getMemberSession } from "@/lib/member-auth"

export async function GET() {
  try {
    const session = await getMemberSession()

    if (!session) {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 })
    }

    const supabase = createAdminClient()

    // Get member
    const { data: member, error: memberError } = await supabase
      .from("members")
      .select("*")
      .eq("id", session.memberId)
      .single()

    if (memberError || !member) {
      return NextResponse.json({ error: "Member not found" }, { status: 404 })
    }

    // Get organization
    const { data: organization } = await supabase
      .from("organizations")
      .select("*")
      .eq("id", session.organizationId)
      .single()

    // Get or create wallet
    let { data: wallet } = await supabase.from("member_wallets").select("*").eq("member_id", member.id).maybeSingle()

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

    // Get wallet transactions
    const { data: walletTransactions } = await supabase
      .from("wallet_transactions")
      .select("*")
      .eq("member_id", member.id)
      .order("created_at", { ascending: false })
      .limit(20)

    // Get general transactions
    const { data: generalTransactions } = await supabase
      .from("transactions")
      .select("*")
      .eq("member_id", member.id)
      .order("created_at", { ascending: false })
      .limit(20)

    // Combine transactions
    const transactions = [...(walletTransactions || []), ...(generalTransactions || [])]
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .slice(0, 20)

    // Get savings totals
    const { data: savingsPlans } = await supabase
      .from("savings_plans")
      .select("current_amount, status")
      .eq("member_id", member.id)
      .eq("status", "active")

    const totalSavings = savingsPlans?.reduce((sum, plan) => sum + Number(plan.current_amount || 0), 0) || 0

    return NextResponse.json({
      member,
      organization,
      wallet,
      transactions,
      totalSavings,
      activeSavingsPlans: savingsPlans?.length || 0,
    })
  } catch (error) {
    console.error("Wallet API error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
