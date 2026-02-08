import { createAdminClient } from "@/lib/supabase/server"
import { getMemberSession } from "@/lib/member-auth"
import { NextResponse } from "next/server"

export async function POST(request: Request) {
  try {
    const session = await getMemberSession()

    if (!session || !session.memberId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const body = await request.json()

    const supabase = createAdminClient()

    // Validate required fields
    if (!body.enrollment_id || !body.member_id || !body.program_id || !body.organization_id) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 })
    }

    const amount = Number(body.amount)
    if (isNaN(amount) || amount <= 0) {
      return NextResponse.json({ error: "Invalid contribution amount" }, { status: 400 })
    }

    // Verify member belongs to session
    if (body.member_id !== session.memberId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 })
    }

    // Get member data
    const { data: member } = await supabase
      .from("members")
      .select("*")
      .eq("id", session.memberId)
      .single()

    if (!member) {
      return NextResponse.json({ error: "Member not found" }, { status: 404 })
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

    // Get enrollment
    const { data: enrollment } = await supabase
      .from("member_program_enrollments")
      .select("enrolled_amount")
      .eq("id", body.enrollment_id)
      .single()

    if (!enrollment) {
      return NextResponse.json({ error: "Enrollment not found" }, { status: 404 })
    }

    // Create contribution
    const { data: contribution, error: contributionError } = await supabase
      .from("savings_contributions")
      .insert({
        enrollment_id: body.enrollment_id,
        member_id: body.member_id,
        program_id: body.program_id,
        organization_id: body.organization_id,
        amount: amount,
        contribution_type: "manual",
        payment_method: body.payment_method || "wallet",
        status: "completed",
      })
      .select()
      .single()

    if (contributionError) {
      console.error("Contribution error:", contributionError)
      return NextResponse.json({ error: contributionError.message || "Failed to record contribution" }, { status: 500 })
    }

    // Update enrollment amount
    const { error: enrollmentError } = await supabase
      .from("member_program_enrollments")
      .update({ 
        enrolled_amount: enrollment.enrolled_amount + amount,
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
