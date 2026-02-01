import { createAdminClient } from "@/lib/supabase/server"
import { getMemberSession } from "@/lib/member-auth"
import { NextResponse } from "next/server"

export async function GET(request: Request) {
  try {
    const session = await getMemberSession()

    if (!session || !session.memberId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { searchParams } = new URL(request.url)
    const memberId = searchParams.get("member_id")

    if (!memberId) {
      return NextResponse.json({ error: "Member ID is required" }, { status: 400 })
    }

    // Verify member belongs to session
    if (memberId !== session.memberId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 })
    }

    const supabase = createAdminClient()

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

    if (error) {
      console.error("Error fetching enrollments:", error)
      throw error
    }

    return NextResponse.json(enrollments || [])
  } catch (error) {
    console.error("Error fetching enrollments:", error)
    return NextResponse.json({ error: "Failed to fetch enrollments" }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    const session = await getMemberSession()

    if (!session || !session.memberId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const body = await request.json()

    // Validate required fields
    if (!body.program_id || !body.member_id || !body.organization_id) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 })
    }

    const enrolledAmount = Number(body.enrolled_amount)
    if (isNaN(enrolledAmount) || enrolledAmount <= 0) {
      return NextResponse.json({ error: "Invalid contribution amount" }, { status: 400 })
    }

    // Verify member belongs to session
    if (body.member_id !== session.memberId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 })
    }

    const supabase = createAdminClient()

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
      return NextResponse.json({ error: "Wallet not found. Please contact support." }, { status: 400 })
    }

    if ((wallet.balance || 0) < enrolledAmount) {
      return NextResponse.json({ 
        error: `Insufficient wallet balance. Available: ₦${(wallet.balance || 0).toLocaleString()}` 
      }, { status: 400 })
    }

    // Check if already enrolled
    const { data: existing } = await supabase
      .from("member_program_enrollments")
      .select("id")
      .eq("program_id", body.program_id)
      .eq("member_id", body.member_id)
      .maybeSingle()

    if (existing) {
      return NextResponse.json({ error: "Already enrolled in this program" }, { status: 400 })
    }

    // Parse optional target amount
    const targetAmount = body.target_amount ? Number(body.target_amount) : null

    // Create enrollment
    const { data: enrollment, error: enrollmentError } = await supabase
      .from("member_program_enrollments")
      .insert({
        program_id: body.program_id,
        member_id: body.member_id,
        organization_id: body.organization_id,
        enrolled_amount: enrolledAmount,
        target_amount: targetAmount && !isNaN(targetAmount) ? targetAmount : null,
        enrollment_status: "active",
        enrollment_date: new Date().toISOString(),
      })
      .select()
      .single()

    if (enrollmentError) {
      console.error("Enrollment error:", enrollmentError)
      return NextResponse.json({ error: enrollmentError.message || "Failed to create enrollment" }, { status: 500 })
    }

    // Record the contribution
    const { error: contributionError } = await supabase.from("savings_contributions").insert({
      enrollment_id: enrollment.id,
      member_id: body.member_id,
      program_id: body.program_id,
      organization_id: body.organization_id,
      amount: enrolledAmount,
      contribution_type: "manual",
      payment_method: "wallet",
      status: "completed",
    })

    if (contributionError) {
      console.error("Contribution recording error:", contributionError)
    }

    // Use admin client for wallet operations to bypass RLS
    const adminClient = createAdminClient()
    
    // Deduct from wallet
    const { error: walletUpdateError } = await adminClient
      .from("member_wallets")
      .update({ 
        balance: (wallet.balance || 0) - enrolledAmount,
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
      amount: enrolledAmount,
      balance_before: wallet.balance || 0,
      balance_after: (wallet.balance || 0) - enrolledAmount,
      description: `Enrolled in savings program`,
      status: "completed",
    })

    if (txError) {
      console.error("Transaction recording error:", txError)
    }

    // Increment the savings program's current_participants count
    const { error: participantError } = await adminClient.rpc('increment_savings_program_participants', {
      program_id: body.program_id
    })

    if (participantError) {
      // If RPC doesn't exist, use manual increment
      const { data: program } = await adminClient
        .from("savings_programs")
        .select("current_participants")
        .eq("id", body.program_id)
        .single()

      if (program) {
        await adminClient
          .from("savings_programs")
          .update({ 
            current_participants: (program.current_participants || 0) + 1 
          })
          .eq("id", body.program_id)
      }
    }

    return NextResponse.json(enrollment)
  } catch (error) {
    console.error("Error creating enrollment:", error)
    return NextResponse.json({ error: "Failed to enroll in program" }, { status: 500 })
  }
}
