import { getStaffSession, hasPermission } from "@/lib/staff-auth"
import { NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id: loanId } = await params
    const { action, remarks } = await request.json()
    const session = await getStaffSession()
    if (!session || !hasPermission(session.role, ["loan_officer"])) return NextResponse.json({ error: "Unauthorized" }, { status: 403 })
    const staffId = session.staffDbId
    const staffName = session.fullName
    if (!["approve", "reject"].includes(action)) return NextResponse.json({ error: "Invalid action" }, { status: 400 })

    if (!action || !staffId) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 })
    }

    const supabase = createAdminClient()

    // Get loan details
    const { data: loan } = await supabase
      .from("loans")
      .select("*, members(full_name, member_id, member_wallets(id, balance)), loan_types(code)")
      .eq("id", loanId).eq("organization_id", session.organizationId)
      .single()

    if (!loan) {
      return NextResponse.json({ error: "Loan not found" }, { status: 404 })
    }

    const updateData: any = {
      status: action === "approve" ? "approved" : "rejected",
      reviewed_by: staffId,
      review_date: new Date().toISOString(),
      review_notes: remarks || null,
    }

    if (action === "approve") {
      updateData.approval_date = new Date().toISOString()
      updateData.approved_by = staffId
      updateData.disbursement_date = new Date().toISOString()
      updateData.disbursed_amount = loan.loan_amount

      // Get cooperative wallet
      const { data: coopWallet } = await supabase
        .from("cooperative_wallets")
        .select("*")
        .eq("organization_id", loan.organization_id)
        .single()

      if (!coopWallet) {
        return NextResponse.json({ error: "Cooperative wallet not found" }, { status: 404 })
      }

      if (Number(coopWallet.balance) < Number(loan.loan_amount)) {
        return NextResponse.json({ error: "Insufficient cooperative funds" }, { status: 400 })
      }

      // Get member wallet
      const memberWallet = loan.members?.member_wallets?.[0]
      if (!memberWallet) {
        return NextResponse.json({ error: "Member wallet not found" }, { status: 404 })
      }

      // Debit cooperative wallet
      const newCoopBalance = Number(coopWallet.balance) - Number(loan.loan_amount)
      const newTotalLoans = Number(coopWallet.total_loans_disbursed) + Number(loan.loan_amount)

      await supabase
        .from("cooperative_wallets")
        .update({
          balance: newCoopBalance,
          total_loans_disbursed: newTotalLoans,
          updated_at: new Date().toISOString(),
        })
        .eq("id", coopWallet.id)

      // Credit member wallet
      const newMemberBalance = Number(memberWallet.balance) + Number(loan.loan_amount)
      const newMemberDeposits = Number(memberWallet.total_deposits) + Number(loan.loan_amount)

      await supabase
        .from("member_wallets")
        .update({
          balance: newMemberBalance,
          total_deposits: newMemberDeposits,
          updated_at: new Date().toISOString(),
        })
        .eq("id", memberWallet.id)

      // Record transactions
      await supabase.from("transactions").insert([
        {
          organization_id: loan.organization_id,
          wallet_id: coopWallet.id,
          transaction_type: "loan_disbursement",
          amount: loan.loan_amount,
          balance_before: coopWallet.balance,
          balance_after: newCoopBalance,
          description: `Loan disbursement to ${loan.members?.full_name}`,
          loan_id: loanId,
          status: "completed",
          metadata: {
            loan_code: loan.loan_types?.code,
            member_id: loan.members?.member_id,
            approved_by: staffName,
          },
        },
        {
          organization_id: loan.organization_id,
          member_id: loan.member_id,
          wallet_id: memberWallet.id,
          transaction_type: "loan_received",
          amount: loan.loan_amount,
          balance_before: memberWallet.balance,
          balance_after: newMemberBalance,
          description: `Loan received - ${loan.loan_types?.code}`,
          loan_id: loanId,
          status: "completed",
          metadata: {
            loan_code: loan.loan_types?.code,
            approved_by: staffName,
          },
        },
      ])

      // Notify member
      await supabase.from("notifications").insert({
        organization_id: loan.organization_id,
        member_id: loan.member_id,
        title: "Loan Approved",
        message: `Your loan application for ₦${Number(loan.loan_amount).toLocaleString()} has been approved and disbursed to your wallet.`,
        notification_type: "loan_approved",
        related_entity_type: "loan",
        related_entity_id: loanId,
        is_read: false,
      })
    } else {
      updateData.rejection_reason = remarks

      // Notify member of rejection
      await supabase.from("notifications").insert({
        organization_id: loan.organization_id,
        member_id: loan.member_id,
        title: "Loan Rejected",
        message: `Your loan application has been rejected. Reason: ${remarks || "Not specified"}`,
        notification_type: "loan_rejected",
        related_entity_type: "loan",
        related_entity_id: loanId,
        is_read: false,
      })
    }

    const { error } = await supabase.from("loans").update(updateData).eq("id", loanId)

    if (error) {
      console.error("[v0] Loan update error:", error)
      return NextResponse.json({ error: "Failed to update loan" }, { status: 500 })
    }

    // Log activity
    await supabase.from("staff_activity_logs").insert({
      organization_id: loan.organization_id,
      staff_name: staffName,
      staff_role: "loan_officer",
      action: action === "approve" ? "Loan Approved" : "Loan Rejected",
      action_category: "loan_management",
      target_type: "loan",
      target_id: loanId,
      target_name: `${loan.loan_types?.code || "Loan"} - ${loan.members?.member_id}`,
      details: {
        loan_code: loan.loan_types?.code,
        member_name: loan.members?.full_name,
        member_id: loan.members?.member_id,
        amount: loan.loan_amount,
        remarks: remarks || null,
        disbursed: action === "approve",
      },
    })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("[v0] Review error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}

