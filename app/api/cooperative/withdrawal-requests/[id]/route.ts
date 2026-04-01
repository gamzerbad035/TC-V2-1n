import { type NextRequest, NextResponse } from "next/server"
import { createClient, createAdminClient } from "@/lib/supabase/server"

export const dynamic = "force-dynamic"

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const supabase = await createClient()
    const adminClient = createAdminClient()

    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Get organization admin
    const { data: orgAdmin } = await adminClient
      .from("organization_admins")
      .select("organization_id, full_name")
      .eq("user_id", user.id)
      .maybeSingle()

    if (!orgAdmin?.organization_id) {
      return NextResponse.json({ error: "Not authorized" }, { status: 403 })
    }

    const body = await request.json()
    const { action, notes, rejection_reason } = body

    if (!action || !["approve", "reject", "disburse"].includes(action)) {
      return NextResponse.json({ error: "Invalid action" }, { status: 400 })
    }

    // Get the withdrawal request
    const { data: withdrawalRequest, error: fetchError } = await adminClient
      .from("withdrawal_requests")
      .select("*, members(*), savings_plans(*)")
      .eq("id", id)
      .eq("organization_id", orgAdmin.organization_id)
      .single()

    if (fetchError || !withdrawalRequest) {
      return NextResponse.json({ error: "Request not found" }, { status: 404 })
    }

    if (action === "approve") {
      // Update request status to approved
      const { error: updateError } = await adminClient
        .from("withdrawal_requests")
        .update({
          status: "approved",
          processed_by: user.id,
          processed_at: new Date().toISOString(),
        })
        .eq("id", id)

      if (updateError) {
        console.error("[v0] Error approving request:", updateError)
        return NextResponse.json({ error: "Failed to approve request" }, { status: 500 })
      }

      return NextResponse.json({ success: true, message: "Withdrawal request approved" })
    }

    if (action === "reject") {
      if (!rejection_reason) {
        return NextResponse.json({ error: "Rejection reason is required" }, { status: 400 })
      }

      const { error: updateError } = await adminClient
        .from("withdrawal_requests")
        .update({
          status: "rejected",
          rejection_reason,
          processed_by: user.id,
          processed_at: new Date().toISOString(),
        })
        .eq("id", id)

      if (updateError) {
        console.error("[v0] Error rejecting request:", updateError)
        return NextResponse.json({ error: "Failed to reject request" }, { status: 500 })
      }

      return NextResponse.json({ success: true, message: "Withdrawal request rejected" })
    }

    if (action === "disburse") {
      // Ensure request is approved first
      if (withdrawalRequest.status !== "approved") {
        return NextResponse.json({ error: "Request must be approved before disbursement" }, { status: 400 })
      }

      // Deduct from savings plan
      const { data: plan } = await adminClient
        .from("savings_plans")
        .select("current_amount")
        .eq("id", withdrawalRequest.savings_plan_id)
        .single()

      if (!plan || plan.current_amount < withdrawalRequest.amount) {
        return NextResponse.json({ error: "Insufficient savings balance" }, { status: 400 })
      }

      // Update savings plan balance
      const { error: planError } = await adminClient
        .from("savings_plans")
        .update({
          current_amount: plan.current_amount - withdrawalRequest.amount,
          updated_at: new Date().toISOString(),
        })
        .eq("id", withdrawalRequest.savings_plan_id)

      if (planError) {
        console.error("[v0] Error updating savings plan:", planError)
        return NextResponse.json({ error: "Failed to update savings balance" }, { status: 500 })
      }

      // Mark as disbursed
      const { error: updateError } = await adminClient
        .from("withdrawal_requests")
        .update({
          status: "disbursed",
          processed_by: user.id,
          processed_at: new Date().toISOString(),
        })
        .eq("id", id)

      if (updateError) {
        console.error("[v0] Error marking as disbursed:", updateError)
        return NextResponse.json({ error: "Failed to update request status" }, { status: 500 })
      }

      return NextResponse.json({ success: true, message: "Withdrawal disbursed successfully" })
    }

    return NextResponse.json({ error: "Unknown action" }, { status: 400 })
  } catch (error) {
    console.error("[v0] Withdrawal request action error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
