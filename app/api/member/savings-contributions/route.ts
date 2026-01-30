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

    // Get member's wallet balance
    const { data: wallet } = await supabase
      .from("wallets")
      .select("balance")
      .eq("member_id", body.member_id)
      .single()

    if (!wallet || wallet.balance < body.amount) {
      return NextResponse.json({ error: "Insufficient wallet balance" }, { status: 400 })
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
        amount: body.amount,
        contribution_type: "manual",
        payment_method: body.payment_method,
        status: "completed",
      })
      .select()
      .single()

    if (contributionError) throw contributionError

    // Update enrollment amount
    await supabase
      .from("member_program_enrollments")
      .update({ 
        enrolled_amount: enrollment.enrolled_amount + body.amount,
        updated_at: new Date().toISOString()
      })
      .eq("id", body.enrollment_id)

    // Deduct from wallet
    await supabase
      .from("wallets")
      .update({ 
        balance: wallet.balance - body.amount,
        updated_at: new Date().toISOString()
      })
      .eq("member_id", body.member_id)

    // Record wallet transaction
    await supabase.from("wallet_transactions").insert({
      wallet_id: member.id,
      member_id: body.member_id,
      organization_id: body.organization_id,
      transaction_type: "debit",
      amount: body.amount,
      description: `Contribution to savings program`,
      status: "completed",
    })

    return NextResponse.json(contribution)
  } catch (error) {
    console.error("Error creating contribution:", error)
    return NextResponse.json({ error: "Failed to add contribution" }, { status: 500 })
  }
}
