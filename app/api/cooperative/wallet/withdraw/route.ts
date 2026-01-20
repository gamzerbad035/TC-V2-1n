import { NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"

export async function POST(request: Request) {
  try {
    const body = await request.json()
    const { organizationId, amount, description, adminId, adminName, bankCode, accountNumber, accountName } = body

    if (!organizationId || !amount || amount <= 0) {
      return NextResponse.json({ error: "Invalid request - missing organization or amount" }, { status: 400 })
    }

    const supabase = createAdminClient()

    // Get current wallet
    const { data: wallet, error: walletError } = await supabase
      .from("cooperative_wallets")
      .select("*")
      .eq("organization_id", organizationId)
      .single()

    if (walletError || !wallet) {
      return NextResponse.json({ error: "Wallet not found" }, { status: 404 })
    }

    if (Number(wallet.balance) < Number(amount)) {
      return NextResponse.json({ error: "Insufficient funds" }, { status: 400 })
    }

    // If bank details provided, initiate Paystack transfer
    let transferReference = null
    if (bankCode && accountNumber) {
      // Get Paystack settings
      const { data: paystackSettings } = await supabase
        .from("paystack_settings")
        .select("secret_key")
        .eq("organization_id", organizationId)
        .eq("is_enabled", true)
        .maybeSingle()

      const secretKey = paystackSettings?.secret_key || process.env.PAYSTACK_SECRET_KEY

      if (secretKey) {
        // Create transfer recipient
        const recipientRes = await fetch("https://api.paystack.co/transferrecipient", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${secretKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            type: "nuban",
            name: accountName || "Recipient",
            account_number: accountNumber,
            bank_code: bankCode,
            currency: "NGN",
          }),
        })

        const recipientData = await recipientRes.json()

        if (recipientData.status && recipientData.data?.recipient_code) {
          // Initiate transfer
          const transferRes = await fetch("https://api.paystack.co/transfer", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${secretKey}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              source: "balance",
              amount: amount * 100, // Paystack uses kobo
              recipient: recipientData.data.recipient_code,
              reason: description || "Cooperative withdrawal",
            }),
          })

          const transferData = await transferRes.json()

          if (!transferData.status) {
            console.error("[Withdrawal] Transfer failed:", transferData)
            // Continue with local deduction even if Paystack fails
          } else {
            transferReference = transferData.data?.reference
          }
        }
      }
    }

    const newBalance = Number(wallet.balance) - Number(amount)
    const newTotalWithdrawals = Number(wallet.total_withdrawals || 0) + Number(amount)

    // Update wallet
    const { error: updateError } = await supabase
      .from("cooperative_wallets")
      .update({
        balance: newBalance,
        total_withdrawals: newTotalWithdrawals,
        updated_at: new Date().toISOString(),
      })
      .eq("id", wallet.id)

    if (updateError) {
      console.error("[Withdrawal] Wallet update error:", updateError)
      return NextResponse.json({ error: "Failed to update wallet" }, { status: 500 })
    }

    // Record transaction
    await supabase.from("transactions").insert({
      organization_id: organizationId,
      wallet_id: wallet.id,
      transaction_type: "cooperative_withdrawal",
      amount: amount,
      balance_before: wallet.balance,
      balance_after: newBalance,
      description: description || "Cooperative wallet withdrawal",
      payment_method: bankCode ? "bank_transfer" : "internal",
      payment_reference: transferReference,
      status: "completed",
      metadata: {
        withdrawn_by: adminName,
        admin_id: adminId,
        bank_code: bankCode,
        account_number: accountNumber,
        account_name: accountName,
      },
    })

    // Log activity
    await supabase.from("staff_activity_logs").insert({
      organization_id: organizationId,
      staff_name: adminName || "Admin",
      staff_role: "cooperative_admin",
      action: "Wallet Withdrawal",
      action_category: "financial",
      target_type: "cooperative_wallet",
      target_id: wallet.id,
      details: {
        amount: amount,
        description: description,
        balance_after: newBalance,
        bank_code: bankCode,
        account_number: accountNumber,
      },
    })

    return NextResponse.json({ success: true, newBalance, transferReference })
  } catch (error) {
    console.error("[Withdrawal] Error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
