import { type NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"
import crypto from "crypto"

export async function POST(req: NextRequest) {
  try {
    const body = await req.text()
    const signature = req.headers.get("x-paystack-signature")

    const adminSupabase = createAdminClient()
    const { data: paystackSettings } = await adminSupabase
      .from("paystack_settings")
      .select("secret_key")
      .is("organization_id", null)
      .single()

    if (!paystackSettings?.secret_key) {
      console.error("[v0] Paystack webhook: No Paystack settings found")
      return NextResponse.json({ error: "Paystack not configured" }, { status: 400 })
    }

    // Verify signature
    const hash = crypto.createHmac("sha512", paystackSettings.secret_key).update(body).digest("hex")

    if (hash !== signature) {
      console.error("[v0] Paystack webhook: Invalid signature")
      return NextResponse.json({ error: "Invalid signature" }, { status: 400 })
    }

    const event = JSON.parse(body)
    console.log("[v0] Paystack webhook event:", event.event)

    // Handle charge.success event (for DVA deposits and card payments)
    if (event.event === "charge.success") {
      const data = event.data
      // New cooperative checkout intents are credited only through their scoped,
      // idempotent verification endpoint; never infer a member from the admin email.
      if(data.metadata?.payment_type==='cooperative_wallet')return NextResponse.json({received:true,type:'cooperative_wallet_checkout'})
      const amount = data.amount / 100 // Convert from kobo to naira

      console.log("[v0] Charge success - channel:", data.channel, "amount:", amount)

      if (data.metadata?.deposit_type === "cooperative_wallet_funding") {
        console.log("[v0] Processing cooperative wallet deposit")

        const organizationId = data.metadata?.organization_id
        if (!organizationId) {
          console.error("[v0] No organization_id in metadata")
          return NextResponse.json({ error: "Missing organization_id" }, { status: 400 })
        }

        // Get cooperative wallet
        const { data: wallet } = await adminSupabase
          .from("cooperative_wallets")
          .select("*")
          .eq("organization_id", organizationId)
          .single()

        if (!wallet) {
          console.error("[v0] Cooperative wallet not found for:", organizationId)
          return NextResponse.json({ error: "Wallet not found" }, { status: 404 })
        }

        const currentBalance = Number(wallet.balance) || 0
        const newBalance = currentBalance + amount

        // Update cooperative wallet
        await adminSupabase
          .from("cooperative_wallets")
          .update({
            balance: newBalance,
            updated_at: new Date().toISOString(),
          })
          .eq("id", wallet.id)

        // Record transaction
        await adminSupabase.from("cooperative_transactions").insert({
          wallet_id: wallet.id,
          organization_id: organizationId,
          transaction_type: "deposit",
          amount: amount,
          balance_before: currentBalance,
          balance_after: newBalance,
          status: "completed",
          payment_method: "paystack",
          payment_reference: data.reference,
          description: `Wallet funding via Paystack`,
          initiated_by: data.metadata?.admin_id,
          initiated_by_name: data.metadata?.admin_name,
        })

        console.log("[v0] Cooperative wallet deposit processed successfully")
        return NextResponse.json({ received: true, type: "cooperative_deposit" })
      }

      let member = null

      if (data.channel === "dedicated_nuban") {
        // Look up member by Paystack virtual account number
        const accountNumber = data.dedicated_account?.account_number || data.authorization?.receiver_bank_account_number

        console.log("[v0] DVA transfer - account number:", accountNumber)

        if (accountNumber) {
          // Try looking up by paystack_account_number first (most accurate)
          const { data: foundMemberPaystack, error: paystackError } = await adminSupabase
            .from("members")
            .select("*, member_wallets(*)")
            .eq("paystack_account_number", accountNumber)
            .maybeSingle()

          if (paystackError) {
            console.error("[v0] Member Paystack lookup error:", paystackError)
          }
          
          member = foundMemberPaystack

          // Fallback to virtual_account_number for backward compatibility
          if (!member) {
            const { data: foundMemberVirtual, error: virtualError } = await adminSupabase
              .from("members")
              .select("*, member_wallets(*)")
              .eq("virtual_account_number", accountNumber)
              .maybeSingle()

            if (virtualError) {
              console.error("[v0] Member virtual lookup error:", virtualError)
            }
            member = foundMemberVirtual
          }
        }

        // Additional fallback: try to find by paystack customer code
        if (!member && data.customer?.customer_code) {
          console.log("[v0] Trying customer code lookup:", data.customer.customer_code)
          const { data: foundMember } = await adminSupabase
            .from("members")
            .select("*, member_wallets(*)")
            .eq("paystack_customer_code", data.customer.customer_code)
            .maybeSingle()
          member = foundMember
        }
      } else if (data.metadata?.member_id) {
        // For card payments with member_id in metadata
        console.log("[v0] Card payment - member_id:", data.metadata.member_id)
        const { data: foundMember } = await adminSupabase
          .from("members")
          .select("*, member_wallets(*)")
          .eq("id", data.metadata.member_id)
          .maybeSingle()
        member = foundMember
      }

      if (member) {
        console.log("[v0] Found member:", member.id, member.full_name)

        const wallet = member.member_wallets?.[0]
        const currentBalance = Number(wallet?.balance) || Number(member.account_balance) || 0
        const newBalance = currentBalance + amount

        console.log("[v0] Updating balance - current:", currentBalance, "new:", newBalance)

        // Update member balance
        await adminSupabase.from("members").update({ account_balance: newBalance }).eq("id", member.id)

        // Update wallet if exists
        if (wallet) {
          await adminSupabase
            .from("member_wallets")
            .update({
              balance: newBalance,
              total_deposits: (Number(wallet.total_deposits) || 0) + amount,
              updated_at: new Date().toISOString(),
            })
            .eq("id", wallet.id)
        } else {
          // Create wallet if doesn't exist
          await adminSupabase.from("member_wallets").insert({
            member_id: member.id,
            organization_id: member.organization_id,
            balance: newBalance,
            total_deposits: amount,
            total_withdrawals: 0,
          })
        }

        // Record transaction
        await adminSupabase.from("transactions").insert({
          member_id: member.id,
          organization_id: member.organization_id,
          wallet_id: wallet?.id,
          transaction_type: "deposit",
          amount: amount,
          balance_before: currentBalance,
          balance_after: newBalance,
          status: "completed",
          payment_method: "paystack",
          payment_reference: data.reference,
          paystack_reference: data.reference,
          description:
            data.channel === "dedicated_nuban"
              ? `Bank transfer deposit via ${data.authorization?.sender_bank || "Virtual Account"}`
              : `Card deposit via Paystack`,
          metadata: {
            channel: data.channel,
            bank: data.authorization?.bank,
            sender_name: data.authorization?.sender_name,
            sender_bank: data.authorization?.sender_bank,
            sender_bank_account_number: data.authorization?.sender_bank_account_number,
          },
        })

        // Create notification for member
        await adminSupabase.from("notifications").insert({
          member_id: member.id,
          organization_id: member.organization_id,
          title: "Deposit Successful",
          message: `Your deposit of ₦${amount.toLocaleString()} has been credited to your wallet.`,
          notification_type: "success",
          is_read: false,
        })

        console.log("[v0] Deposit processed successfully for member:", member.id)
      } else {
        console.error("[v0] Could not find member for this transaction")
      }
    }

    // Handle dedicatedaccount.assign.success for DVA creation
    if (event.event === "dedicatedaccount.assign.success") {
      const data = event.data
      console.log("[v0] DVA assigned:", data)

      // Update member with virtual account details if we have customer code
      if (data.customer?.customer_code) {
        const { error } = await adminSupabase
          .from("members")
          .update({
            virtual_account_number: data.dedicated_account?.account_number,
            virtual_account_bank: data.dedicated_account?.bank?.name,
            virtual_account_name: data.dedicated_account?.account_name,
            paystack_dva_id: data.dedicated_account?.id?.toString(),
          })
          .eq("paystack_customer_code", data.customer.customer_code)

        if (error) {
          console.error("[v0] Failed to update member DVA:", error)
        }
      }
    }

    return NextResponse.json({ received: true })
  } catch (error) {
    console.error("[v0] Webhook error:", error)
    return NextResponse.json({ error: "Webhook processing failed" }, { status: 500 })
  }
}

