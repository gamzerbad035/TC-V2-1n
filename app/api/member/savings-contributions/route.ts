import { createClient, createAdminClient } from "@/lib/supabase/server"
import { NextResponse } from "next/server"

export async function POST(request: Request) {
  try {
    const supabase = await createClient()
    const body = await request.json()

    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Validate required fields
    if (!body.enrollment_id || !body.member_id || !body.program_id || !body.organization_id) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 })
    }

    const amount = Number(body.amount)
    if (isNaN(amount) || amount <= 0) {
      return NextResponse.json({ error: "Invalid contribution amount" }, { status: 400 })
    }

    // Verify member belongs to user
    const { data: member } = await supabase
      .from("members")
      .select("*")
      .eq("id", body.member_id)
      .eq("user_id", user.id)
      .single()

    if (!member) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 })
    }

    // Get member's wallet from member_wallets table
    const { data: wallet, error: walletError } = await supabase
      .from("member_wallets")
      .select("id, balance")
      .eq("member_id", body.member_id)
      .single()

    if (walletError || !wallet) {
      console.error("Wallet lookup error:", walletError)
      return NextResponse.json({ error: "Wallet not found" }, { status: 400 })
    }

    if ((wallet.balance || 0) < amount) {
      return NextResponse.json({ 
        error: `Insufficient wallet balance. Available: ₦${(wallet.balance || 0).toLocaleString()}` 
      }, { status: 400 })
    }

    // Get enrollment with correct table and column names
    const { data: enrollment } = await supabase
      .from("member_savings_enrollments")
      .select("current_balance, total_contributed")
      .eq("id", body.enrollment_id)
      .single()

    if (!enrollment) {
      return NextResponse.json({ error: "Enrollment not found" }, { status: 404 })
    }

    const currentBalance = enrollment.current_balance || 0
    const totalContributed = enrollment.total_contributed || 0

    // Create contribution with correct column names
    const { data: contribution, error: contributionError } = await supabase
      .from("savings_contributions")
      .insert({
        enrollment_id: body.enrollment_id,
        member_id: body.member_id,
        program_id: body.program_id,
        organization_id: body.organization_id,
        amount: amount,
        balance_before: currentBalance,
        balance_after: currentBalance + amount,
        contribution_type: "contribution",
        payment_method: body.payment_method || "wallet",
        status: "completed",
      })
      .select()
      .single()

    if (contributionError) {
      console.error("Contribution error:", contributionError)
      return NextResponse.json({ error: contributionError.message || "Failed to record contribution" }, { status: 500 })
    }

    // Update enrollment balance and total contributions
    const { error: enrollmentError } = await supabase
      .from("member_savings_enrollments")
      .update({ 
        current_balance: currentBalance + amount,
        total_contributed: totalContributed + amount,
        updated_at: new Date().toISOString()
      })
      .eq("id", body.enrollment_id)

    if (enrollmentError) {
      console.error("Enrollment update error:", enrollmentError)
    }

    // Use admin client for wallet operations to bypass RLS
    const adminClient = createAdminClient()
    
    // Deduct from wallet
    const { error: walletUpdateError } = await adminClient
      .from("member_wallets")
      .update({ 
        balance: (wallet.balance || 0) - amount,
        updated_at: new Date().toISOString()
      })
      .eq("id", wallet.id)

    if (walletUpdateError) {
      console.error("Wallet update error:", walletUpdateError)
      return NextResponse.json({ error: "Failed to update wallet balance" }, { status: 500 })
    }

    // Record transaction in the transactions table
    const { error: txError } = await adminClient.from("transactions").insert({
      wallet_id: wallet.id,
      member_id: body.member_id,
      organization_id: body.organization_id,
      transaction_type: "savings_contribution",
      amount: amount,
      balance_before: wallet.balance || 0,
      balance_after: (wallet.balance || 0) - amount,
      description: `Contribution to savings program`,
      status: "completed",
    })

    if (txError) {
      console.error("Transaction recording error:", txError)
    }

    return NextResponse.json(contribution)
  } catch (error) {
    console.error("Error creating contribution:", error)
    return NextResponse.json({ error: "Failed to add contribution" }, { status: 500 })
  }
}
