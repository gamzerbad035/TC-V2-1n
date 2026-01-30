import { createClient } from "@/lib/supabase/server"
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

    // Get member's wallet - try both by member_id and id
    let wallet = null
    const { data: walletByMemberId } = await supabase
      .from("wallets")
      .select("id, balance")
      .eq("member_id", body.member_id)
      .single()
    
    if (walletByMemberId) {
      wallet = walletByMemberId
    } else {
      const { data: walletById } = await supabase
        .from("wallets")
        .select("id, balance")
        .eq("id", body.member_id)
        .single()
      wallet = walletById
    }

    if (!wallet) {
      return NextResponse.json({ error: "Wallet not found" }, { status: 400 })
    }

    if (wallet.balance < amount) {
      return NextResponse.json({ 
        error: `Insufficient wallet balance. Available: ₦${wallet.balance.toLocaleString()}` 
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

    // Deduct from wallet
    const { error: walletError } = await supabase
      .from("wallets")
      .update({ 
        balance: wallet.balance - amount,
        updated_at: new Date().toISOString()
      })
      .eq("id", wallet.id)

    if (walletError) {
      console.error("Wallet update error:", walletError)
    }

    // Record wallet transaction
    const { error: txError } = await supabase.from("wallet_transactions").insert({
      wallet_id: wallet.id,
      member_id: body.member_id,
      organization_id: body.organization_id,
      transaction_type: "debit",
      amount: amount,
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
