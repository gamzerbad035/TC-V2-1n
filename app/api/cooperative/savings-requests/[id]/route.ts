import { NextResponse } from "next/server"
import { createClient, createAdminClient } from "@/lib/supabase/server"

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    const supabase = await createClient()
    const adminClient = createAdminClient()
    const body = await request.json()
    const { action, notes } = body

    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Get organization admin using admin client
    const { data: orgAdmin } = await adminClient
      .from("organization_admins")
      .select("organization_id")
      .eq("user_id", user.id)
      .maybeSingle()

    if (!orgAdmin) {
      return NextResponse.json({ error: "Not an admin" }, { status: 403 })
    }

    // Get the request first
    const { data: savingsRequest, error: requestError } = await adminClient
      .from("savings_contribution_requests")
      .select("*")
      .eq("id", id)
      .single()

    if (requestError || !savingsRequest) {
      console.error("Request not found:", requestError)
      return NextResponse.json({ error: "Request not found" }, { status: 404 })
    }

    // Verify request belongs to the admin's organization
    if (savingsRequest.organization_id !== orgAdmin.organization_id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 })
    }

    // Get member details separately
    const { data: member } = await adminClient
      .from("members")
      .select("id, organization_id")
      .eq("id", savingsRequest.member_id)
      .single()

    // Get enrollment details separately — column is enrolled_amount not current_balance
    const { data: enrollment } = await adminClient
      .from("member_program_enrollments")
      .select("id, enrolled_amount, total_contributed, member_id, program_id")
      .eq("id", savingsRequest.enrollment_id)
      .single()

    // If already processed, don't allow updates
    if (savingsRequest.status !== "pending") {
      return NextResponse.json({ error: "Request already processed" }, { status: 400 })
    }

    if (!enrollment) {
      return NextResponse.json({ error: "Enrollment not found" }, { status: 404 })
    }

    const newStatus = action === "approve" ? "approved" : "rejected"

    // For approved contributions, transfer funds from wallet to savings
    if (action === "approve" && savingsRequest.request_type === "contribution") {
      // Get member's wallet from member_wallets table
      const { data: wallet } = await adminClient
        .from("member_wallets")
        .select("*")
        .eq("member_id", savingsRequest.member_id)
        .single()

      if (!wallet || (wallet.balance || 0) < savingsRequest.amount) {
        return NextResponse.json({ error: "Insufficient wallet balance" }, { status: 400 })
      }

      // Start transaction: deduct from wallet, add to enrollment, record contribution
      const { error: walletError } = await adminClient
        .from("member_wallets")
        .update({
          balance: (wallet.balance || 0) - savingsRequest.amount,
        })
        .eq("id", wallet.id)

      if (walletError) {
        return NextResponse.json({ error: "Failed to update wallet" }, { status: 500 })
      }

      // Update enrollment balance — use total_contributed column
      const { error: enrollmentError } = await adminClient
        .from("member_program_enrollments")
        .update({
          total_contributed: (enrollment.total_contributed || 0) + savingsRequest.amount,
        })
        .eq("id", savingsRequest.enrollment_id)

      if (enrollmentError) {
        // Rollback wallet update
        await adminClient
          .from("member_wallets")
          .update({ balance: wallet.balance })
          .eq("id", wallet.id)
        return NextResponse.json({ error: "Failed to update enrollment" }, { status: 500 })
      }

      // Record the contribution
      await adminClient.from("savings_contributions").insert({
        enrollment_id: savingsRequest.enrollment_id,
        amount: savingsRequest.amount,
        contribution_type: "regular",
        source: "wallet_transfer",
      })

      // Record wallet transaction
      await adminClient.from("transactions").insert({
        organization_id: orgAdmin.organization_id,
        member_id: savingsRequest.member_id,
        wallet_id: wallet.id,
        transaction_type: "savings_contribution",
        amount: savingsRequest.amount,
        balance_before: wallet.balance || 0,
        balance_after: (wallet.balance || 0) - savingsRequest.amount,
        status: "completed",
        description: `Contribution to savings program`,
      })
    }

    // For approved withdrawals, transfer funds from savings to wallet
    if (action === "approve" && savingsRequest.request_type === "withdrawal") {
      if ((enrollment.total_contributed || 0) < savingsRequest.amount) {
        return NextResponse.json({ error: "Insufficient savings balance" }, { status: 400 })
      }

      // Get member's wallet from member_wallets table
      const { data: wallet } = await adminClient
        .from("member_wallets")
        .select("*")
        .eq("member_id", savingsRequest.member_id)
        .single()

      if (!wallet) {
        return NextResponse.json({ error: "Wallet not found" }, { status: 404 })
      }

      // Deduct from enrollment total_contributed
      const { error: enrollmentError } = await adminClient
        .from("member_program_enrollments")
        .update({
          total_contributed: Math.max(0, (enrollment.total_contributed || 0) - savingsRequest.amount),
        })
        .eq("id", savingsRequest.enrollment_id)

      if (enrollmentError) {
        return NextResponse.json({ error: "Failed to update enrollment" }, { status: 500 })
      }

      // Add to wallet
      const { error: walletError } = await adminClient
        .from("member_wallets")
        .update({
          balance: (wallet.balance || 0) + savingsRequest.amount,
        })
        .eq("id", wallet.id)

      if (walletError) {
        // Rollback enrollment update
        await adminClient
          .from("member_program_enrollments")
          .update({ total_contributed: enrollment.total_contributed })
          .eq("id", savingsRequest.enrollment_id)
        return NextResponse.json({ error: "Failed to update wallet" }, { status: 500 })
      }

      // Record withdrawal request — include required fields from schema
      await adminClient.from("savings_withdrawal_requests").insert({
        enrollment_id: savingsRequest.enrollment_id,
        member_id: savingsRequest.member_id,
        program_id: enrollment.program_id,
        organization_id: orgAdmin.organization_id,
        requested_amount: savingsRequest.amount,
        available_balance: enrollment.total_contributed || 0,
        status: "approved",
        reviewed_by: user.id,
        reviewed_at: new Date().toISOString(),
      })

      // Record wallet transaction
      await adminClient.from("transactions").insert({
        organization_id: orgAdmin.organization_id,
        member_id: savingsRequest.member_id,
        wallet_id: wallet.id,
        transaction_type: "savings_withdrawal",
        amount: savingsRequest.amount,
        balance_before: (wallet.balance || 0),
        balance_after: (wallet.balance || 0) + savingsRequest.amount,
        status: "completed",
        description: `Withdrawal from savings program`,
      })
    }

    // Update request status
    const { error: updateError } = await adminClient
      .from("savings_contribution_requests")
      .update({
        status: newStatus,
        reviewed_by: user.id,
        reviewed_at: new Date().toISOString(),
        notes,
      })
      .eq("id", id)

    if (updateError) {
      return NextResponse.json({ error: "Failed to update request" }, { status: 500 })
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Error in savings-requests PATCH:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
