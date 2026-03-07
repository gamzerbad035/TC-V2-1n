import { type NextRequest, NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { SUBSCRIPTION_PLANS, type SubscriptionPlan, calculateSubscriptionEndDate } from "@/lib/utils/subscription"
import { sendEmail, emailTemplates } from "@/lib/email"

// Generate unique cooperative ID
function generateCooperativeId(): string {
  // Format: COOP + 8 random digits
  const randomDigits = Math.floor(10000000 + Math.random() * 90000000)
  return `COOP${randomDigits}`
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()

    // Verify super admin
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { data: superAdmin } = await supabase.from("super_admins").select("*").eq("user_id", user.id).single()

    if (!superAdmin) {
      return NextResponse.json({ error: "Unauthorized - Super admin only" }, { status: 403 })
    }

    const body = await request.json()
    const { name, email, phone, address, adminName, password, subscriptionPlan = "standard_annual" } = body

    // Validate the subscription plan
    const validPlans = Object.keys(SUBSCRIPTION_PLANS) as SubscriptionPlan[]
    const selectedPlan: SubscriptionPlan = validPlans.includes(subscriptionPlan) ? subscriptionPlan : "standard_annual"
    const planDetails = SUBSCRIPTION_PLANS[selectedPlan]

    // Generate unique cooperative ID
    let cooperativeId = generateCooperativeId()
    let isUnique = false

    // Ensure uniqueness
    while (!isUnique) {
      const { data: existing } = await supabase
        .from("organizations")
        .select("id")
        .eq("cooperative_id", cooperativeId)
        .maybeSingle()

      if (!existing) {
        isUnique = true
      } else {
        cooperativeId = generateCooperativeId()
      }
    }

    // Generate slug from name
    const slug =
      name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") +
      "-" +
      Math.random().toString(36).substring(2, 6)

    const cooperativePassword = password

    const adminClient = createAdminClient()

    const { data: authData, error: authError } = await adminClient.auth.admin.createUser({
      email,
      password: cooperativePassword,
      email_confirm: true, // Auto-confirm email
      user_metadata: {
        full_name: adminName,
        role: "cooperative_admin",
      },
    })

    if (authError || !authData.user) {
      console.error("[v0] Auth error:", authError)
      throw new Error(`Failed to create user account: ${authError?.message}`)
    }

    console.log("[v0] User created successfully:", authData.user.id)

    // Calculate subscription dates based on selected plan
    const subscriptionStartDate = new Date()
    const subscriptionEndDate = calculateSubscriptionEndDate(subscriptionStartDate, selectedPlan)
    
    // Determine initial subscription status based on plan
    const initialSubscriptionStatus = selectedPlan === "trial" ? "trial" : "active"

    const { data: org, error: orgError } = await adminClient
      .from("organizations")
      .insert({
        name,
        email,
        phone,
        address,
        slug,
        cooperative_id: cooperativeId,
        subscription_plan: selectedPlan,
        subscription_end_date: subscriptionEndDate.toISOString(),
        subscription_start_date: subscriptionStartDate.toISOString(),
        status: "active",
        subscription_status: initialSubscriptionStatus,
        admin_created: true,
        approved_by: user.id,
        approved_at: new Date().toISOString(),
      })
      .select()
      .single()

    if (orgError || !org) {
      await adminClient.auth.admin.deleteUser(authData.user.id)
      console.error("[v0] Org creation error:", orgError)
      throw new Error(`Failed to create organization: ${orgError?.message}`)
    }

    console.log("[v0] Organization created:", org.id)

    const { error: adminLinkError } = await adminClient.from("organization_admins").insert({
      user_id: authData.user.id,
      organization_id: org.id,
      full_name: adminName,
      email: email,
      role: "cooperative_admin",
      is_primary: true,
    })

    if (adminLinkError) {
      await adminClient.from("organizations").delete().eq("id", org.id)
      await adminClient.auth.admin.deleteUser(authData.user.id)
      console.error("[v0] Admin link error:", adminLinkError)
      throw new Error(`Failed to link admin: ${adminLinkError.message}`)
    }

    console.log("[v0] Admin linked to organization_admins successfully")

    const { error: coopUserError } = await adminClient.from("cooperative_users").insert({
      user_id: authData.user.id,
      organization_id: org.id,
      full_name: adminName,
      email: email,
      role: "admin",
      status: "active",
    })

    if (coopUserError) {
      console.error("[v0] Warning - Failed to add to cooperative_users:", coopUserError)
    } else {
      console.log("[v0] Admin added to cooperative_users successfully")
    }

    // Send email with credentials
    try {
      const sendCredentialsUrl = `${process.env.NEXT_PUBLIC_SITE_URL || "https://trustcoopapp.com"}/api/send-credentials`
      console.log("[v0] Sending credentials to:", email)
      
      const emailRes = await fetch(sendCredentialsUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          to: email,
          cooperativeName: name,
          adminName,
          cooperativeId,
          temporaryPassword: cooperativePassword,
        }),
      })

      if (!emailRes.ok) {
        console.error("[v0] Email endpoint returned status:", emailRes.status)
      } else {
        const emailData = await emailRes.json()
        console.log("[v0] Email result:", emailData)
      }

      // Also send a registration confirmation email
      console.log("[v0] Sending registration confirmation email to:", email)
      const confirmationEmail = emailTemplates.cooperativeRegistrationConfirmation({
        cooperativeName: name,
        adminName,
        cooperativeId,
        email,
        planName: planDetails.name,
      })
      await sendEmail({
        to: email,
        subject: confirmationEmail.subject,
        html: confirmationEmail.html,
      })
      console.log("[v0] Registration confirmation email sent successfully")
    } catch (emailError) {
      console.error("[v0] Failed to send credentials email:", emailError)
    }

    return NextResponse.json({
      success: true,
      cooperativeId,
      email,
      message: "Cooperative created successfully",
    })
  } catch (error) {
    console.error("Error creating cooperative:", error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Internal server error" },
      { status: 500 },
    )
  }
}
