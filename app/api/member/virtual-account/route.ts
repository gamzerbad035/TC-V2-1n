import { NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"
import { getMemberSession } from "@/lib/member-auth"
import { cookies } from "next/headers"

export async function POST() {
  try {
    console.log("[v0] ========================================")
    console.log("[v0] Virtual account generation request")
    console.log("[v0] Timestamp:", new Date().toISOString())

    // Check if cookie exists first
    const cookieStore = await cookies()
    const sessionCookie = cookieStore.get("member_session")
    console.log("[v0] Session cookie exists:", !!sessionCookie)

    if (!sessionCookie) {
      console.log("[v0] ERROR: No member_session cookie found in request")
      return NextResponse.json(
        {
          error: "Session expired. Please log out and log in again.",
          code: "NO_SESSION_COOKIE",
        },
        { status: 401 },
      )
    }

    const session = await getMemberSession()

    if (!session) {
      console.log("[v0] ERROR: Session validation failed (cookie exists but invalid)")
      return NextResponse.json(
        {
          error: "Session invalid. Please log out completely and log in again.",
          code: "INVALID_SESSION",
        },
        { status: 401 },
      )
    }

    console.log("[v0] Session data:")
    console.log("[v0] - memberId:", session.memberId)
    console.log("[v0] - email:", session.email)
    console.log("[v0] - organizationId:", session.organizationId)

    const supabase = createAdminClient()

    // First, verify the member exists with a simple count query
    const { count: memberCount, error: countError } = await supabase
      .from("members")
      .select("*", { count: "exact", head: true })
      .eq("id", session.memberId)

    console.log("[v0] Member count for ID:", memberCount, "Error:", countError?.message)

    // Strategy 1: Find by database ID (primary key)
    let member = null
    if (session.memberId) {
      console.log("[v0] Strategy 1: Looking up by database ID:", session.memberId)
      const { data, error } = await supabase
        .from("members")
        .select(`
          id, email, full_name, first_name, last_name, phone, member_id, organization_id,
          virtual_account_number, virtual_account_bank, virtual_account_name,
          paystack_customer_code, paystack_dva_id,
          organizations(id, name)
        `)
        .eq("id", session.memberId)
        .maybeSingle()

      if (error) {
        console.log("[v0] Strategy 1 error:", error.message, error.code)
      } else if (data) {
        console.log("[v0] Strategy 1 SUCCESS - Found member:", data.email)
        member = data
      } else {
        console.log("[v0] Strategy 1 - No member found with this ID")
      }
    }

    // Strategy 2: Find by email + organization
    if (!member && session.email && session.organizationId) {
      console.log("[v0] Strategy 2: email + org:", session.email)
      const { data, error } = await supabase
        .from("members")
        .select(`
          id, email, full_name, first_name, last_name, phone, member_id, organization_id,
          virtual_account_number, virtual_account_bank, virtual_account_name,
          paystack_customer_code, paystack_dva_id,
          organizations(id, name)
        `)
        .eq("email", session.email.toLowerCase().trim())
        .eq("organization_id", session.organizationId)
        .maybeSingle()

      if (error) {
        console.log("[v0] Strategy 2 error:", error.message)
      } else if (data) {
        console.log("[v0] Strategy 2 SUCCESS - Found member:", data.id)
        member = data
      } else {
        console.log("[v0] Strategy 2 - No member found")
      }
    }

    // Strategy 3: Find by public member ID
    if (!member && session.memberPublicId && session.organizationId) {
      console.log("[v0] Strategy 3: public ID:", session.memberPublicId)
      const { data, error } = await supabase
        .from("members")
        .select(`
          id, email, full_name, first_name, last_name, phone, member_id, organization_id,
          virtual_account_number, virtual_account_bank, virtual_account_name,
          paystack_customer_code, paystack_dva_id,
          organizations(id, name)
        `)
        .eq("member_id", session.memberPublicId)
        .eq("organization_id", session.organizationId)
        .maybeSingle()

      if (error) {
        console.log("[v0] Strategy 3 error:", error.message)
      } else if (data) {
        console.log("[v0] Strategy 3 SUCCESS - Found member:", data.id)
        member = data
      }
    }

    // Strategy 4: Global email lookup (last resort)
    if (!member && session.email) {
      console.log("[v0] Strategy 4: Global email lookup")
      const { data, error } = await supabase
        .from("members")
        .select(`
          id, email, full_name, first_name, last_name, phone, member_id, organization_id,
          virtual_account_number, virtual_account_bank, virtual_account_name,
          paystack_customer_code, paystack_dva_id,
          organizations(id, name)
        `)
        .ilike("email", session.email.trim())
        .limit(1)
        .maybeSingle()

      if (error) {
        console.log("[v0] Strategy 4 error:", error.message)
      } else if (data) {
        console.log("[v0] Strategy 4 SUCCESS - Found member globally:", data.id)
        member = data
      }
    }

    if (!member) {
      console.log("[v0] ========================================")
      console.log("[v0] CRITICAL: Member not found with ANY strategy")
      console.log(
        "[v0] Session dump:",
        JSON.stringify(
          {
            memberId: session.memberId,
            email: session.email,
            orgId: session.organizationId,
            publicId: session.memberPublicId,
          },
          null,
          2,
        ),
      )
      console.log("[v0] ========================================")

      // Return detailed error for debugging
      return NextResponse.json(
        {
          error:
            "Member account not found in database. This usually happens when your session has expired. Please log out completely, clear your browser cache, and log in again. If the problem persists, contact your cooperative administrator.",
          code: "MEMBER_NOT_FOUND",
          suggestion: "Try logging out from the menu, then log in again with your credentials.",
          debug:
            process.env.NODE_ENV !== "production"
              ? {
                  sessionMemberId: session.memberId,
                  sessionEmail: session.email,
                  sessionOrgId: session.organizationId,
                }
              : undefined,
        },
        { status: 404 },
      )
    }

    console.log("[v0] Member found successfully!")
    console.log("[v0] - ID:", member.id)
    console.log("[v0] - Email:", member.email)
    console.log("[v0] - Has virtual account:", !!member.virtual_account_number)

    // Check if already has virtual account
    if (member.virtual_account_number) {
      console.log("[v0] Member already has virtual account:", member.virtual_account_number)
      return NextResponse.json({
        success: true,
        message: "Virtual account already exists",
        account: {
          account_number: member.virtual_account_number,
          bank_name: member.virtual_account_bank,
          account_name: member.virtual_account_name,
        },
      })
    }

    // Get Paystack settings
    let secretKey = process.env.PAYSTACK_SECRET_KEY
    console.log("[v0] Global Paystack key configured:", !!secretKey)

    const { data: coopSettings } = await supabase
      .from("paystack_settings")
      .select("secret_key")
      .eq("organization_id", member.organization_id)
      .eq("is_enabled", true)
      .maybeSingle()

    if (coopSettings?.secret_key) {
      console.log("[v0] Using cooperative-specific Paystack key")
      secretKey = coopSettings.secret_key
    }

    if (!secretKey) {
      console.log("[v0] ERROR: No Paystack secret key")
      return NextResponse.json(
        {
          error: "Payment system not configured. Please contact your cooperative administrator to set up Paystack.",
          code: "NO_PAYSTACK_KEY",
        },
        { status: 400 },
      )
    }

    // Create customer on Paystack
    const customerPayload = {
      email: member.email,
      first_name: member.first_name || member.full_name?.split(" ")[0] || "Member",
      last_name: member.last_name || member.full_name?.split(" ").slice(1).join(" ") || member.member_id,
      phone: member.phone || "",
      metadata: {
        member_id: member.id,
        member_code: member.member_id,
        organization_id: member.organization_id,
        organization_name: (member.organizations as any)?.name,
      },
    }

    console.log("[v0] Creating Paystack customer...")
    const customerRes = await fetch("https://api.paystack.co/customer", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secretKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(customerPayload),
    })

    const customerData = await customerRes.json()
    console.log("[v0] Paystack customer response:", customerData.status, customerData.message)

    if (!customerData.status) {
      return NextResponse.json(
        {
          error: customerData.message || "Failed to create payment customer",
          code: "PAYSTACK_CUSTOMER_ERROR",
        },
        { status: 400 },
      )
    }

    // Create dedicated virtual account
    console.log("[v0] Creating virtual account...")
    const dvaRes = await fetch("https://api.paystack.co/dedicated_account", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secretKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        customer: customerData.data.customer_code,
        preferred_bank: "wema-bank",
      }),
    })

    const dvaData = await dvaRes.json()
    console.log("[v0] DVA response:", dvaData.status, dvaData.message)

    if (!dvaData.status) {
      return NextResponse.json(
        {
          error:
            dvaData.message ||
            "Failed to create virtual account. Your cooperative may need additional Paystack verification.",
          code: "PAYSTACK_DVA_ERROR",
        },
        { status: 400 },
      )
    }

    console.log("[v0] Virtual account created:", dvaData.data.account_number)

    // Update member with virtual account details
    const { error: updateError } = await supabase
      .from("members")
      .update({
        virtual_account_number: dvaData.data.account_number,
        virtual_account_bank: dvaData.data.bank?.name || "Wema Bank",
        virtual_account_name: dvaData.data.account_name,
        paystack_customer_code: customerData.data.customer_code,
        paystack_dva_id: dvaData.data.id?.toString(),
      })
      .eq("id", member.id)

    if (updateError) {
      console.log("[v0] Error updating member:", updateError.message)
    } else {
      console.log("[v0] Member updated with virtual account details")
    }

    console.log("[v0] ========================================")
    console.log("[v0] Virtual account generation COMPLETE")
    console.log("[v0] ========================================")

    return NextResponse.json({
      success: true,
      account: {
        account_number: dvaData.data.account_number,
        bank_name: dvaData.data.bank?.name || "Wema Bank",
        account_name: dvaData.data.account_name,
      },
    })
  } catch (error) {
    console.error("[v0] CRITICAL ERROR:", error)
    return NextResponse.json(
      {
        error: "An unexpected error occurred. Please try again or contact support.",
        code: "INTERNAL_ERROR",
      },
      { status: 500 },
    )
  }
}

export async function GET() {
  try {
    const session = await getMemberSession()

    if (!session) {
      return NextResponse.json(
        {
          authenticated: false,
          error: "Not authenticated",
        },
        { status: 401 },
      )
    }

    const supabase = createAdminClient()

    const { data: member, error } = await supabase
      .from("members")
      .select("id, email, full_name, virtual_account_number, virtual_account_bank")
      .eq("id", session.memberId)
      .maybeSingle()

    return NextResponse.json({
      authenticated: true,
      sessionValid: true,
      memberFound: !!member,
      hasVirtualAccount: !!member?.virtual_account_number,
      session: {
        memberId: session.memberId,
        email: session.email,
        organizationId: session.organizationId,
      },
      member: member
        ? {
            id: member.id,
            email: member.email,
            name: member.full_name,
          }
        : null,
    })
  } catch (error) {
    return NextResponse.json(
      {
        error: "Check failed",
        details: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 },
    )
  }
}
