import { createClient } from "@/lib/supabase/server"
import { NextResponse } from "next/server"

export async function GET(request: Request) {
  try {
    const supabase = await createClient()
    const { searchParams } = new URL(request.url)
    const memberId = searchParams.get("member_id")

    if (!memberId) {
      return NextResponse.json({ error: "Member ID is required" }, { status: 400 })
    }

    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Fetch member's enrollments with program details
    const { data: enrollments, error } = await supabase
      .from("member_program_enrollments")
      .select(`
        *,
        savings_programs (*)
      `)
      .eq("member_id", memberId)
      .eq("enrollment_status", "active")
      .order("created_at", { ascending: false })

    if (error) throw error

    return NextResponse.json(enrollments || [])
  } catch (error) {
    console.error("Error fetching enrollments:", error)
    return NextResponse.json({ error: "Failed to fetch enrollments" }, { status: 500 })
  }
}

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

    if (!wallet || wallet.balance < body.enrolled_amount) {
      return NextResponse.json({ error: "Insufficient wallet balance" }, { status: 400 })
    }

    // Check if already enrolled
    const { data: existing } = await supabase
      .from("member_program_enrollments")
      .select("id")
      .eq("program_id", body.program_id)
      .eq("member_id", body.member_id)
      .single()

    if (existing) {
      return NextResponse.json({ error: "Already enrolled in this program" }, { status: 400 })
    }

    // Create enrollment
    const { data: enrollment, error: enrollmentError } = await supabase
      .from("member_program_enrollments")
      .insert({
        program_id: body.program_id,
        member_id: body.member_id,
        organization_id: body.organization_id,
        enrolled_amount: body.enrolled_amount,
        target_amount: body.target_amount,
      })
      .select()
      .single()

    if (enrollmentError) throw enrollmentError

    // Record the contribution
    await supabase.from("savings_contributions").insert({
      enrollment_id: enrollment.id,
      member_id: body.member_id,
      program_id: body.program_id,
      organization_id: body.organization_id,
      amount: body.enrolled_amount,
      contribution_type: "manual",
      payment_method: "wallet",
      status: "completed",
    })

    // Deduct from wallet
    await supabase
      .from("wallets")
      .update({ 
        balance: wallet.balance - body.enrolled_amount,
        updated_at: new Date().toISOString()
      })
      .eq("member_id", body.member_id)

    // Record wallet transaction
    await supabase.from("wallet_transactions").insert({
      wallet_id: member.id,
      member_id: body.member_id,
      organization_id: body.organization_id,
      transaction_type: "debit",
      amount: body.enrolled_amount,
      description: `Enrolled in savings program`,
      status: "completed",
    })

    return NextResponse.json(enrollment)
  } catch (error) {
    console.error("Error creating enrollment:", error)
    return NextResponse.json({ error: "Failed to enroll in program" }, { status: 500 })
  }
}
