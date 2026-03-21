import { type NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"
import { getMemberSession } from "@/lib/member-auth"
import { verifyPaystackPayment } from "@/lib/paystack"

export async function POST(request: NextRequest) {
  try {
    const session = await getMemberSession()

    if (!session) {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 })
    }

    const { reference } = await request.json()

    if (!reference) {
      return NextResponse.json({ error: "Reference is required" }, { status: 400 })
    }

    const supabase = createAdminClient()

    // Get member using session.memberId (JWT-based session field)
    const { data: member, error: memberError } = await supabase
      .from("members")
      .select("*")
      .eq("id", session.memberId)
      .single()

    if (memberError || !member) {
      return NextResponse.json({ error: "Member not found" }, { status: 404 })
    }

    // Find transaction by reference_number OR paystack_reference (support both)
    const { data: transaction } = await supabase
      .from("transactions")
      .select("*")
      .eq("member_id", member.id)
      .or(`reference_number.eq.${reference},paystack_reference.eq.${reference}`)
      .maybeSingle()

    // If already completed, return success immediately
    if (transaction?.status === "completed") {
      const { data: wallet } = await supabase
        .from("member_wallets")
        .select("balance")
        .eq("member_id", member.id)
        .single()
      return NextResponse.json({
        success: true,
        amount: transaction.amount,
        balance: wallet?.balance,
        message: "Payment already processed",
      })
    }

    // Get Paystack settings — org-specific first, then global
    let secretKey: string | null = null

    const { data: orgSettings } = await supabase
      .from("paystack_settings")
      .select("secret_key, is_active, is_enabled")
      .eq("organization_id", member.organization_id)
      .maybeSingle()

    if (orgSettings?.secret_key && (orgSettings?.is_active || orgSettings?.is_enabled)) {
      secretKey = orgSettings.secret_key
    } else {
      const { data: globalSettings } = await supabase
        .from("paystack_settings")
        .select("secret_key, is_active, is_enabled")
        .is("organization_id", null)
        .maybeSingle()
      secretKey = globalSettings?.secret_key || process.env.PAYSTACK_SECRET_KEY || null
    }

    if (!secretKey) {
      return NextResponse.json({ error: "Payment verification not configured" }, { status: 400 })
    }

    // Verify with Paystack
    const verifyResponse = await verifyPaystackPayment(reference, secretKey)

    if (!verifyResponse.status || verifyResponse.data.status !== "success") {
      if (transaction) {
        await supabase.from("transactions").update({ status: "failed" }).eq("id", transaction.id)
      }
      return NextResponse.json({ error: "Payment verification failed" }, { status: 400 })
    }

    const amountPaid = verifyResponse.data.amount / 100 // Convert from kobo

    // Get or create wallet
    let { data: wallet } = await supabase
      .from("member_wallets")
      .select("*")
      .eq("member_id", member.id)
      .maybeSingle()

    if (!wallet) {
      const { data: newWallet } = await supabase
        .from("member_wallets")
        .insert({
          member_id: member.id,
          organization_id: member.organization_id,
          balance: 0,
          total_deposits: 0,
          total_withdrawals: 0,
        })
        .select()
        .single()
      wallet = newWallet
    }

    const balanceBefore = Number(wallet?.balance) || 0
    const balanceAfter = balanceBefore + amountPaid

    // Update wallet balance atomically
    const { error: walletUpdateError } = await supabase
      .from("member_wallets")
      .update({
        balance: balanceAfter,
        total_deposits: (Number(wallet?.total_deposits) || 0) + amountPaid,
        updated_at: new Date().toISOString(),
      })
      .eq("id", wallet?.id)

    if (walletUpdateError) {
      console.error("[v0] Wallet update error:", walletUpdateError)
      return NextResponse.json({ error: "Failed to update wallet balance" }, { status: 500 })
    }

    // Update or create transaction record
    if (transaction) {
      await supabase
        .from("transactions")
        .update({
          status: "completed",
          balance_before: balanceBefore,
          balance_after: balanceAfter,
          wallet_id: wallet?.id,
          updated_at: new Date().toISOString(),
        })
        .eq("id", transaction.id)
    } else {
      await supabase.from("transactions").insert({
        member_id: member.id,
        organization_id: member.organization_id,
        wallet_id: wallet?.id,
        transaction_type: "deposit",
        amount: amountPaid,
        balance_before: balanceBefore,
        balance_after: balanceAfter,
        status: "completed",
        payment_method: "paystack",
        reference_number: reference,
        description: `Wallet deposit of ₦${amountPaid.toLocaleString()}`,
      })
    }

    // Sync account_balance on members table
    await supabase
      .from("members")
      .update({ account_balance: balanceAfter })
      .eq("id", member.id)

    return NextResponse.json({
      success: true,
      amount: amountPaid,
      balance: balanceAfter,
      message: "Deposit successful",
    })
  } catch (error) {
    console.error("[v0] Deposit verification error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
