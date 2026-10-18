import { getMemberSession } from "@/lib/member-auth"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/server"
import { NextResponse } from "next/server"

// POST - Generate a REAL Paystack Dedicated Virtual Account (DVA)
export async function POST() {
  const session = await getMemberSession()
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const adminClient = createAdminClient()
  const supabase = adminClient

  // Get member data
  const { data: member, error: memberError } = await supabase
    .from("members")
    .select("id, organization_id, full_name, email, phone, virtual_account_number, paystack_account_number, paystack_customer_code")
    .eq("id", session.memberId).eq("organization_id", session.organizationId)
    .single()

  if (memberError || !member) {
    return NextResponse.json({ error: "Member not found" }, { status: 404 })
  }

  // Check if member already has a Paystack account number
  if (member.paystack_account_number) {
    return NextResponse.json({
      success: true,
      accountNumber: member.paystack_account_number,
      message: "Paystack virtual account already exists",
    })
  }

  // Get organization's Paystack settings
  const { data: paystackSettings, error: settingsError } = await adminClient
    .from("paystack_settings")
    .select("secret_key, public_key, is_active")
    .eq("organization_id", member.organization_id)
    .eq("is_active", true)
    .single()

  console.log("[v0] Paystack settings check:", { 
    found: !!paystackSettings, 
    error: settingsError?.message,
    organizationId: member.organization_id 
  })

  // Paystack configuration is REQUIRED for real virtual accounts
  if (!paystackSettings?.secret_key) {
    console.error("[v0] Paystack not configured for organization:", member.organization_id)
    return NextResponse.json({ 
      error: "Paystack Integration Required", 
      message: "Your cooperative administrator needs to configure Paystack API credentials in Settings before you can generate a virtual account number. Please contact your administrator.",
      requiresSetup: true 
    }, { status: 400 })
  }

  // Create REAL Paystack Dedicated Virtual Account (DVA)
  try {
    console.log("[v0] Creating Paystack customer for:", member.email)
    
    // Step 1: Create or retrieve Paystack customer
    const customerResponse = await fetch("https://api.paystack.co/customer", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${paystackSettings.secret_key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: member.email,
        first_name: member.full_name.split(" ")[0] || member.full_name,
        last_name: member.full_name.split(" ").slice(1).join(" ") || "Member",
        phone: member.phone || "",
      }),
    })

    const customerData = await customerResponse.json()
    
    if (!customerResponse.ok) {
      console.error("[v0] Paystack customer creation failed:", customerData)
      
      // Check if customer already exists
      if (customerData.message?.includes("Customer already exists") || customerData.message?.includes("already created")) {
        // Try to fetch existing customer
        const fetchResponse = await fetch(`https://api.paystack.co/customer/${encodeURIComponent(member.email)}`, {
          method: "GET",
          headers: {
            Authorization: `Bearer ${paystackSettings.secret_key}`,
            "Content-Type": "application/json",
          },
        })
        
        const fetchData = await fetchResponse.json()
        if (fetchResponse.ok && fetchData.data?.customer_code) {
          console.log("[v0] Retrieved existing customer:", fetchData.data.customer_code)
          customerData.data = fetchData.data
        } else {
          return NextResponse.json({ 
            error: "Failed to create Paystack customer", 
            message: customerData.message || "Unable to create customer account with Paystack"
          }, { status: 500 })
        }
      } else {
        return NextResponse.json({ 
          error: "Failed to create Paystack customer", 
          message: customerData.message || "Unable to create customer account with Paystack"
        }, { status: 500 })
      }
    }

    const customerCode = customerData.data?.customer_code

    if (!customerCode) {
      console.error("[v0] No customer code received from Paystack")
      return NextResponse.json({ 
        error: "Invalid Paystack response", 
        message: "Paystack did not return a valid customer code"
      }, { status: 500 })
    }

    console.log("[v0] Paystack customer created/retrieved:", customerCode)

    // Step 2: Create Dedicated Virtual Account (DVA)
    console.log("[v0] Creating Paystack DVA for customer:", customerCode)
    
    const dvaResponse = await fetch("https://api.paystack.co/dedicated_account", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${paystackSettings.secret_key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        customer: customerCode,
        preferred_bank: "wema-bank", // Wema Bank - can also use "titan-paystack"
      }),
    })

    const dvaData = await dvaResponse.json()

    if (!dvaResponse.ok || !dvaData.data?.account_number) {
      console.error("[v0] Paystack DVA creation failed:", dvaData)
      
      // Check if DVA already exists for this customer
      if (dvaData.message?.includes("already") || dvaData.message?.includes("exist")) {
        // Try to fetch existing DVA
        const fetchDvaResponse = await fetch(`https://api.paystack.co/dedicated_account?customer=${customerCode}`, {
          method: "GET",
          headers: {
            Authorization: `Bearer ${paystackSettings.secret_key}`,
            "Content-Type": "application/json",
          },
        })
        
        const fetchDvaData = await fetchDvaResponse.json()
        if (fetchDvaResponse.ok && fetchDvaData.data?.length > 0) {
          console.log("[v0] Retrieved existing DVA")
          dvaData.data = fetchDvaData.data[0]
        } else {
          return NextResponse.json({ 
            error: "Failed to create virtual account", 
            message: dvaData.message || "Unable to create virtual account with Paystack. Please try again later."
          }, { status: 500 })
        }
      } else {
        return NextResponse.json({ 
          error: "Failed to create virtual account", 
          message: dvaData.message || "Unable to create virtual account with Paystack. Please try again later."
        }, { status: 500 })
      }
    }

    const accountNumber = dvaData.data?.account_number
    const bankName = dvaData.data?.bank?.name || "Wema Bank"
    const accountName = dvaData.data?.account_name || member.full_name

    console.log("[v0] Paystack DVA created successfully:", {
      accountNumber,
      bankName,
      accountName,
      customerCode
    })

    // Step 3: Update member record with Paystack DVA details
    const { error: updateError } = await adminClient
      .from("members")
      .update({
        // Store in both old and new columns for backward compatibility
        virtual_account_number: accountNumber,
        virtual_account_bank: bankName,
        virtual_account_name: accountName,
        // Paystack-specific columns
        paystack_customer_code: customerCode,
        paystack_account_number: accountNumber,
        paystack_bank_name: bankName,
        paystack_account_name: accountName,
        updated_at: new Date().toISOString(),
      })
      .eq("id", member.id)

    if (updateError) {
      console.error("[v0] Error updating member with DVA:", updateError)
      return NextResponse.json({ 
        error: "Failed to save account details", 
        message: "Virtual account was created but failed to save to database. Please contact support."
      }, { status: 500 })
    }

    console.log("[v0] Member updated with DVA details successfully")

    return NextResponse.json({
      success: true,
      accountNumber: accountNumber,
      bankName: bankName,
      accountName: accountName,
      customerCode: customerCode,
      message: "Real Paystack virtual account created successfully! You can now receive deposits.",
      isPaystackAccount: true,
    })
  } catch (error: any) {
    console.error("[v0] Paystack API error:", error)
    return NextResponse.json({ 
      error: "Virtual account creation failed", 
      message: error.message || "An unexpected error occurred while creating your virtual account. Please try again or contact support.",
      details: process.env.NODE_ENV === "development" ? error.toString() : undefined
    }, { status: 500 })
  }
}

