import { createClient, createAdminClient } from "@/lib/supabase/server"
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

    // Fetch member's enrollments with program details using correct table and column names
    const { data: enrollments, error } = await supabase
      .from("member_savings_enrollments")
      .select(`
        id,
        program_id,
        member_id,
        organization_id,
        enrollment_date,
        monthly_contribution_amount,
        current_balance,
        total_contributed,
        interest_earned,
        total_withdrawn,
        auto_debit_enabled,
        status,
        approval_status,
        created_at,
        savings_programs (*)
      `)
      .eq("member_id", memberId)
      .eq("status", "active")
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

    // Validate required fields
    if (!body.program_id || !body.member_id || !body.organization_id) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 })
    }

    const enrolledAmount = Number(body.enrolled_amount)
    if (isNaN(enrolledAmount) || enrolledAmount <= 0) {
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
      return NextResponse.json({ error: "Wallet not found. Please contact support." }, { status: 400 })
    }

    if ((wallet.balance || 0) < enrolledAmount) {
      return NextResponse.json({ 
        error: `Insufficient wallet balance. Available: ₦${(wallet.balance || 0).toLocaleString()}` 
      }, { status: 400 })
    }

    // Check if already enrolled - use correct table and column names
    const { data: existing } = await supabase
      .from("member_savings_enrollments")
      .select("id")
      .eq("program_id", body.program_id)
      .eq("member_id", body.member_id)
      .maybeSingle()

    if (existing) {
      return NextResponse.json({ error: "Already enrolled in this program" }, { status: 400 })
    }

    // Parse monthly contribution amount
    const monthlyContribution = body.monthly_contribution_amount ? Number(body.monthly_contribution_amount) : null

    // Create enrollment - use correct table and column names matching the database schema
    const { data: enrollment, error: enrollmentError } = await supabase
      .from("member_savings_enrollments")
      .insert({
        program_id: body.program_id,
        member_id: body.member_id,
        organization_id: body.organization_id,
        current_balance: enrolledAmount,
        total_contributed: enrolledAmount,
        monthly_contribution_amount: monthlyContribution,
        status: "active",
        approval_status: "approved",
        enrollment_date: new Date().toISOString(),
      })
      .select()
      .single()

    if (enrollmentError) {
      console.error("Enrollment error:", enrollmentError)
      return NextResponse.json({ error: enrollmentError.message || "Failed to create enrollment" }, { status: 500 })
    }

    // Record the contribution with correct column names
    const { error: contributionError } = await supabase.from("savings_contributions").insert({
      enrollment_id: enrollment.id,
      member_id: body.member_id,
      program_id: body.program_id,
      organization_id: body.organization_id,
      amount: enrolledAmount,
      balance_before: 0,
      balance_after: enrolledAmount,
      contribution_type: "enrollment",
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

    return NextResponse.json(enrollment)
  } catch (error) {
    console.error("Error creating enrollment:", error)
    return NextResponse.json({ error: "Failed to enroll in program" }, { status: 500 })
  }
}
