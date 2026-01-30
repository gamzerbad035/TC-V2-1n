import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"

export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  try {
    const supabase = await createClient()
    const body = await request.json()
    const { action, notes } = body

    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Get organization admin
    const { data: orgAdmin } = await supabase
      .from("organization_admins")
      .select("organization_id")
      .eq("user_id", user.id)
      .single()

    if (!orgAdmin) {
      return NextResponse.json({ error: "Not an admin" }, { status: 403 })
    }

    // Get the request with enrollment and member details
    const { data: savingsRequest, error: requestError } = await supabase
      .from("savings_contribution_requests")
      .select(`
        *,
        member:members!inner(organization_id),
        enrollment:member_program_enrollments(
          current_balance,
          member_id,
          savings_program_id
        )
      `)
      .eq("id", params.id)
      .single()

    if (requestError || !savingsRequest) {
      return NextResponse.json({ error: "Request not found" }, { status: 404 })
    }

    // Verify member belongs to the admin's organization
    if (savingsRequest.member.organization_id !== orgAdmin.organization_id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 })
    }

    // If already processed, don't allow updates
    if (savingsRequest.status !== "pending") {
      return NextResponse.json({ error: "Request already processed" }, { status: 400 })
    }

    const newStatus = action === "approve" ? "approved" : "rejected"

    // For approved contributions, transfer funds from wallet to savings
    if (action === "approve" && savingsRequest.request_type === "contribution") {
      // Get member's wallet from member_wallets table
      const { data: wallet } = await supabase
        .from("member_wallets")
        .select("*")
        .eq("member_id", savingsRequest.member_id)
        .single()

      if (!wallet || (wallet.balance || 0) < savingsRequest.amount) {
        return NextResponse.json({ error: "Insufficient wallet balance" }, { status: 400 })
      }

      // Start transaction: deduct from wallet, add to enrollment, record contribution
      const { error: walletError } = await supabase
        .from("member_wallets")
        .update({
          balance: (wallet.balance || 0) - savingsRequest.amount,
        })
        .eq("id", wallet.id)

      if (walletError) {
        return NextResponse.json({ error: "Failed to update wallet" }, { status: 500 })
      }

      // Update enrollment balance
      const { error: enrollmentError } = await supabase
        .from("member_program_enrollments")
        .update({
          current_balance: savingsRequest.enrollment.current_balance + savingsRequest.amount,
        })
        .eq("id", savingsRequest.enrollment_id)

      if (enrollmentError) {
        // Rollback wallet update
        await supabase
          .from("member_wallets")
          .update({ balance: wallet.balance })
          .eq("id", wallet.id)
        return NextResponse.json({ error: "Failed to update enrollment" }, { status: 500 })
      }

      // Record the contribution
      await supabase.from("savings_contributions").insert({
        enrollment_id: savingsRequest.enrollment_id,
        amount: savingsRequest.amount,
        contribution_type: "regular",
        source: "wallet_transfer",
      })

      // Record wallet transaction
      await supabase.from("transactions").insert({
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
      if (savingsRequest.enrollment.current_balance < savingsRequest.amount) {
        return NextResponse.json({ error: "Insufficient savings balance" }, { status: 400 })
      }

      // Get member's wallet from member_wallets table
      const { data: wallet } = await supabase
        .from("member_wallets")
        .select("*")
        .eq("member_id", savingsRequest.member_id)
        .single()

      if (!wallet) {
        return NextResponse.json({ error: "Wallet not found" }, { status: 404 })
      }

      // Deduct from enrollment
      const { error: enrollmentError } = await supabase
        .from("member_program_enrollments")
        .update({
          current_balance: savingsRequest.enrollment.current_balance - savingsRequest.amount,
        })
        .eq("id", savingsRequest.enrollment_id)

      if (enrollmentError) {
        return NextResponse.json({ error: "Failed to update enrollment" }, { status: 500 })
      }

      // Add to wallet
      const { error: walletError } = await supabase
        .from("member_wallets")
        .update({
          balance: (wallet.balance || 0) + savingsRequest.amount,
        })
        .eq("id", wallet.id)

      if (walletError) {
        // Rollback enrollment update
        await supabase
          .from("member_program_enrollments")
          .update({ current_balance: savingsRequest.enrollment.current_balance })
          .eq("id", savingsRequest.enrollment_id)
        return NextResponse.json({ error: "Failed to update wallet" }, { status: 500 })
      }

      // Record withdrawal request
      await supabase.from("savings_withdrawal_requests").insert({
        enrollment_id: savingsRequest.enrollment_id,
        amount: savingsRequest.amount,
        status: "approved",
        processed_by: user.id,
      })

      // Record wallet transaction
      await supabase.from("transactions").insert({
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
    const { error: updateError } = await supabase
      .from("savings_contribution_requests")
      .update({
        status: newStatus,
        reviewed_by: user.id,
        reviewed_at: new Date().toISOString(),
        notes,
      })
      .eq("id", params.id)

    if (updateError) {
      return NextResponse.json({ error: "Failed to update request" }, { status: 500 })
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("[v0] Error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
