import { NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { sendEmail, emailTemplates } from "@/lib/email"
import { SUBSCRIPTION_PLANS, type SubscriptionPlan, calculateSubscriptionEndDate } from "@/lib/utils/subscription"
import {
  validateSubscriptionPlan,
  validateOrganizationCreation,
  getConstraintViolationMessage,
  getInitialSubscriptionStatus,
  VALID_SUBSCRIPTION_PLANS,
} from "@/lib/utils/subscription-validation"

export async function POST(request: Request) {
  try {
    const body = await request.json()
    const {
      orgName,
      officialEmail,
      officialPhone,
      registrationNumber,
      adminName,
      adminEmail,
      password,
      address,
      subscriptionPlan = "standard_annual",
    } = body

    // Comprehensive server-side validation
    const validationResult = validateOrganizationCreation({
      orgName,
      officialEmail,
      subscriptionPlan,
      adminName,
      adminEmail,
      password,
    })

    if (!validationResult.isValid) {
      const errorMessages = validationResult.errors.map((e) => e.message).join(". ")
      return NextResponse.json(
        {
          error: errorMessages,
          errors: validationResult.errors,
          code: "VALIDATION_ERROR",
        },
        { status: 400 },
      )
    }

    // Validate the subscription plan specifically to prevent constraint violations
    console.log("[v0] Validating subscription plan:", subscriptionPlan)
    const planValidation = validateSubscriptionPlan(subscriptionPlan)
    console.log("[v0] Plan validation result:", planValidation)
    
    if (!planValidation.isValid) {
      console.log("[v0] Invalid plan detected:", subscriptionPlan)
      return NextResponse.json(
        {
          error: planValidation.error || "Invalid subscription plan selected",
          code: "INVALID_PLAN",
          suggestions: planValidation.suggestions,
          availablePlans: VALID_SUBSCRIPTION_PLANS.map((p) => ({
            code: p,
            name: SUBSCRIPTION_PLANS[p].name,
            price: SUBSCRIPTION_PLANS[p].priceNaira,
          })),
        },
        { status: 400 },
      )
    }

    // Use validated plan
    const selectedPlan = planValidation.plan as SubscriptionPlan
    console.log("[v0] Selected plan after validation:", selectedPlan)
    const planDetails = SUBSCRIPTION_PLANS[selectedPlan]

    if (!planDetails) {
      return NextResponse.json(
        {
          error: "The selected subscription plan is not available. Please choose a different plan.",
          code: "PLAN_UNAVAILABLE",
          availablePlans: VALID_SUBSCRIPTION_PLANS,
        },
        { status: 400 },
      )
    }

    const supabase = createAdminClient()

    // Generate slug from organization name
    const orgSlug =
      orgName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") +
      "-" +
      Math.random().toString(36).substring(2, 6)

    // Check for duplicate organization email
    const { data: existingOrgEmail } = await supabase
      .from("organizations")
      .select("email")
      .eq("email", officialEmail)
      .maybeSingle()

    if (existingOrgEmail) {
      return NextResponse.json({ error: "This organization email is already registered." }, { status: 400 })
    }

    // Check for duplicate admin email
    const { data: existingAdminEmail } = await supabase
      .from("organization_admins")
      .select("email")
      .eq("email", adminEmail)
      .maybeSingle()

    if (existingAdminEmail) {
      return NextResponse.json({ error: "This admin email is already registered." }, { status: 400 })
    }

    // Create auth user using admin client (auto-confirmed)
    const { data: authData, error: authError } = await supabase.auth.admin.createUser({
      email: adminEmail,
      password: password,
      email_confirm: true,
      user_metadata: {
        full_name: adminName,
        role: "cooperative_admin",
      },
    })

    if (authError) {
      console.error("[v0] Auth error:", authError)
      return NextResponse.json({ error: `Failed to create account: ${authError.message}` }, { status: 400 })
    }

    if (!authData.user) {
      return NextResponse.json({ error: "Failed to create user account" }, { status: 400 })
    }

    console.log("[v0] Created auth user:", authData.user.id)

    // Generate cooperative ID
    const coopId = `COOP${Date.now().toString().slice(-8)}`

    // Calculate subscription dates based on selected plan
    const subscriptionStartDate = new Date()
    const subscriptionEndDate = calculateSubscriptionEndDate(subscriptionStartDate, selectedPlan)

    // Determine initial subscription status based on plan (validated)
    const initialSubscriptionStatus = getInitialSubscriptionStatus(selectedPlan)

    // Create organization
    const { data: orgData, error: orgError } = await supabase
      .from("organizations")
      .insert({
        cooperative_id: coopId,
        name: orgName,
        slug: orgSlug,
        email: officialEmail,
        phone: officialPhone,
        address: address || null,
        registration_number: registrationNumber || null,
        subscription_plan: selectedPlan,
        subscription_status: initialSubscriptionStatus,
        subscription_start_date: subscriptionStartDate.toISOString(),
        subscription_end_date: subscriptionEndDate.toISOString(),
        status: "pending",
      })
      .select()
      .single()

    if (orgError) {
      // Rollback: delete auth user
      await supabase.auth.admin.deleteUser(authData.user.id)
      console.error("[v0] Org creation error:", orgError)

      // Handle specific constraint violations with user-friendly messages
      const userFriendlyMessage = getConstraintViolationMessage(orgError.message)

      return NextResponse.json(
        {
          error: userFriendlyMessage,
          code: orgError.code || "ORG_CREATE_ERROR",
          details: process.env.NODE_ENV === "development" ? orgError.message : undefined,
        },
        { status: 400 },
      )
    }

    if (!orgData) {
      await supabase.auth.admin.deleteUser(authData.user.id)
      return NextResponse.json({ error: "Failed to create organization" }, { status: 400 })
    }

    // Create organization admin link
    const { error: adminError } = await supabase
      .from("organization_admins")
      .insert({
        user_id: authData.user.id,
        organization_id: orgData.id,
        full_name: adminName,
        email: adminEmail,
        is_primary: true,
        role: "super_admin",
      })
      .select()
      .single()

    if (adminError) {
      // Rollback: delete organization and auth user
      await supabase.from("organizations").delete().eq("id", orgData.id)
      await supabase.auth.admin.deleteUser(authData.user.id)
      console.error("[v0] Admin link error:", adminError)
      return NextResponse.json({ error: `Failed to link administrator: ${adminError.message}` }, { status: 400 })
    }

    console.log("[v0] Registration successful for cooperative:", coopId)

    try {
      const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://trustcoopapp.com"

      const emailContent = emailTemplates.cooperativeCredentials({
        adminName,
        cooperativeName: orgName,
        cooperativeId: coopId,
        email: adminEmail,
        temporaryPassword: password,
        loginUrl: `${siteUrl}/auth/login`,
      })

      const emailResult = await sendEmail({
        to: adminEmail,
        subject: emailContent.subject,
        html: emailContent.html,
        tags: [
          { name: "type", value: "registration" },
          { name: "cooperative", value: coopId },
        ],
      })

      if (emailResult.success) {
        console.log("[v0] Registration confirmation email sent to:", adminEmail)
      } else {
        console.log("[v0] Email service unavailable, credentials logged:")
        console.log("=".repeat(60))
        console.log("COOPERATIVE REGISTRATION CREDENTIALS")
        console.log("=".repeat(60))
        console.log("Cooperative Name:", orgName)
        console.log("Cooperative ID:", coopId)
        console.log("Admin Email:", adminEmail)
        console.log("Password:", password)
        console.log("Login URL:", `${siteUrl}/auth/login`)
        console.log("=".repeat(60))
      }
    } catch (emailError) {
      console.error("[v0] Failed to send registration email:", emailError)
    }

    return NextResponse.json({
      success: true,
      cooperativeId: coopId,
      email: adminEmail,
      plan: selectedPlan,
      planName: planDetails.name,
      priceNaira: planDetails.priceNaira,
    })
  } catch (error) {
    console.error("[v0] Registration error:", error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "An error occurred during registration" },
      { status: 500 },
    )
  }
}
