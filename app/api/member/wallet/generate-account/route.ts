import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { NextResponse } from "next/server"

// POST - Generate a 10-digit Paystack DVA account number
export async function POST() {
  const supabase = await createClient()
  const adminClient = createAdminClient()

  const {
    data: { session },
  } = await supabase.auth.getSession()

  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  // Get member data
  const { data: member, error: memberError } = await supabase
    .from("members")
    .select("id, organization_id, full_name, email, phone, virtual_account_number")
    .eq("user_id", session.user.id)
    .single()

  if (memberError || !member) {
    return NextResponse.json({ error: "Member not found" }, { status: 404 })
  }

  // Check if member already has an account number
  if (member.virtual_account_number) {
    return NextResponse.json({
      success: true,
      accountNumber: member.virtual_account_number,
      message: "Account number already exists",
    })
  }

  // Get organization's Paystack settings
  const { data: paystackSettings } = await adminClient
    .from("paystack_settings")
    .select("secret_key, is_active")
    .eq("organization_id", member.organization_id)
    .eq("is_active", true)
    .single()

  if (!paystackSettings?.secret_key) {
    // Generate a local 10-digit account number if Paystack is not configured
    const accountNumber = generateLocalAccountNumber(member.id)
    
    // Update member with local account number
    const { error: updateError } = await adminClient
      .from("members")
      .update({
        virtual_account_number: accountNumber,
        virtual_account_bank: "TrustCoop Internal",
        virtual_account_name: member.full_name,
        updated_at: new Date().toISOString(),
      })
      .eq("id", member.id)

    if (updateError) {
      console.error("Error updating member account:", updateError)
      return NextResponse.json({ error: "Failed to generate account number" }, { status: 500 })
    }

    return NextResponse.json({
      success: true,
      accountNumber,
      bankName: "TrustCoop Internal",
      accountName: member.full_name,
      message: "Local account number generated successfully",
    })
  }

  // Call Paystack API to create a Dedicated Virtual Account
  try {
    // First, create or get customer
    const customerResponse = await fetch("https://api.paystack.co/customer", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${paystackSettings.secret_key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: member.email,
        first_name: member.full_name.split(" ")[0],
        last_name: member.full_name.split(" ").slice(1).join(" ") || member.full_name.split(" ")[0],
        phone: member.phone,
      }),
    })

    const customerData = await customerResponse.json()
    
    if (!customerResponse.ok) {
      console.error("Paystack customer creation error:", customerData)
      // Fall back to local account number
      return generateFallbackAccount(adminClient, member)
    }

    const customerCode = customerData.data?.customer_code

    // Create Dedicated Virtual Account
    const dvaResponse = await fetch("https://api.paystack.co/dedicated_account", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${paystackSettings.secret_key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        customer: customerCode,
        preferred_bank: "wema-bank", // or "titan-paystack" for Titan
      }),
    })

    const dvaData = await dvaResponse.json()

    if (!dvaResponse.ok || !dvaData.data?.account_number) {
      console.error("Paystack DVA creation error:", dvaData)
      // Fall back to local account number
      return generateFallbackAccount(adminClient, member)
    }

    // Update member with Paystack DVA details
    const { error: updateError } = await adminClient
      .from("members")
      .update({
        virtual_account_number: dvaData.data.account_number,
        virtual_account_bank: dvaData.data.bank?.name || "Wema Bank",
        virtual_account_name: dvaData.data.account_name || member.full_name,
        paystack_customer_code: customerCode,
        paystack_account_number: dvaData.data.account_number,
        paystack_bank_name: dvaData.data.bank?.name || "Wema Bank",
        updated_at: new Date().toISOString(),
      })
      .eq("id", member.id)

    if (updateError) {
      console.error("Error updating member with DVA:", updateError)
      return NextResponse.json({ error: "Failed to save account details" }, { status: 500 })
    }

    return NextResponse.json({
      success: true,
      accountNumber: dvaData.data.account_number,
      bankName: dvaData.data.bank?.name || "Wema Bank",
      accountName: dvaData.data.account_name || member.full_name,
      message: "Paystack virtual account created successfully",
    })
  } catch (error) {
    console.error("Paystack API error:", error)
    // Fall back to local account number
    return generateFallbackAccount(adminClient, member)
  }
}

// Generate a 10-digit local account number
function generateLocalAccountNumber(memberId: string): string {
  // Use timestamp and member ID to create a unique 10-digit number
  const timestamp = Date.now().toString().slice(-6)
  const memberHash = memberId.replace(/-/g, "").slice(0, 4).toUpperCase()
  const numericHash = memberHash.split("").map((c) => c.charCodeAt(0) % 10).join("")
  const accountNumber = (timestamp + numericHash).slice(0, 10).padStart(10, "0")
  return accountNumber
}

// Fallback function to generate local account
async function generateFallbackAccount(adminClient: any, member: any) {
  const accountNumber = generateLocalAccountNumber(member.id)
  
  const { error: updateError } = await adminClient
    .from("members")
    .update({
      virtual_account_number: accountNumber,
      virtual_account_bank: "TrustCoop Internal",
      virtual_account_name: member.full_name,
      updated_at: new Date().toISOString(),
    })
    .eq("id", member.id)

  if (updateError) {
    return NextResponse.json({ error: "Failed to generate account number" }, { status: 500 })
  }

  return NextResponse.json({
    success: true,
    accountNumber,
    bankName: "TrustCoop Internal",
    accountName: member.full_name,
    message: "Local account number generated (Paystack unavailable)",
  })
}
