import { allowAuthRequest } from "@/lib/auth-actions"
import { normalizeEmail, validPassword, siteUrl } from "@/lib/auth-input"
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
      officialEmail: rawOfficialEmail,
      officialPhone,
      registrationNumber,
      adminName,
      adminEmail: rawAdminEmail,
      password,
      address,
      subscriptionPlan = "standard_annual",
    } = body

    const officialEmail = normalizeEmail(rawOfficialEmail)
    const adminEmail = normalizeEmail(rawAdminEmail)
    if (!adminEmail || !officialEmail || !validPassword(password)) return NextResponse.json({ error: "Enter valid emails and a password of 8–72 characters with uppercase, lowercase, a number and a symbol" }, { status: 400 })
    if (!await allowAuthRequest(`cooperative-register:${adminEmail}`, 3)) return NextResponse.json({ error: "Too many attempts. Try again later." }, { status: 429 })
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

    const planValidation = validateSubscriptionPlan(subscriptionPlan)
    
    if (!planValidation.isValid) {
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

    // Determine if this is a trial registration — trials are auto-approved
    const isTrial = selectedPlan === "trial"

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
      email_confirm: false,
      user_metadata: {
        full_name: adminName,
        role: "cooperative_admin",
      },
    })

    if (authError) {
      return NextResponse.json({ error: `Failed to create account: ${authError.message}` }, { status: 400 })
    }

    if (!authData.user) {
      return NextResponse.json({ error: "Failed to create user account" }, { status: 400 })
    }

    // Generate cooperative ID
    const coopId = `COOP${Date.now().toString().slice(-8)}`

    // Calculate subscription dates based on selected plan
    const subscriptionStartDate = new Date()
    const subscriptionEndDate = calculateSubscriptionEndDate(subscriptionStartDate, selectedPlan)

    // Determine initial subscription status based on plan (validated)
    const initialSubscriptionStatus = getInitialSubscriptionStatus(selectedPlan)

    // Create organization
    // Trial plans: set status "active" immediately (no approval needed)
    // Paid plans: set status "pending" until super_admin approves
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
        // Trials are auto-approved and immediately active; paid plans require manual approval
        status: isTrial ? "active" : "pending",
        ...(isTrial && {
          approved_at: new Date().toISOString(),
          approved_by: "system_auto_trial",
        }),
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

    // For trial plans: initialize cooperative wallet immediately so the dashboard works on first login
    if (isTrial) {
      const { error: walletError } = await supabase
        .from("cooperative_wallets")
        .insert({
          organization_id: orgData.id,
          balance: 0,
          total_loans_disbursed: 0,
          total_repayments_received: 0,
          total_deposits: 0,
          total_withdrawals: 0,
        })
      if (walletError && !walletError.message?.includes("duplicate")) {
        console.error("[v0] Trial wallet init error (non-critical):", walletError)
      }
    }

    let verificationEmailSent = false
    try {
      const { data: link, error: linkError } = await supabase.auth.admin.generateLink({ type: "magiclink", email: adminEmail })
      if (linkError || !link.properties.hashed_token) throw new Error("Could not generate verification link")
      const url = `${siteUrl()}/auth/confirm?token_hash=${encodeURIComponent(link.properties.hashed_token)}`
      const result = await sendEmail({ to: adminEmail, subject: "Verify your TrustCoop administrator email", html: `<p>Confirm your email to finish creating your TrustCoop administrator account.</p><p><a href="${url}">Verify email address</a></p><p>After verification, sign in with the password you chose. Your Cooperative ID is ${coopId}.</p>` })
      verificationEmailSent = result.success
    } catch { console.error("Administrator verification email could not be delivered") }

    return NextResponse.json({
      success: true,
      verificationEmailSent,
      cooperativeId: coopId,
      email: adminEmail,
      plan: selectedPlan,
      planName: planDetails.name,
      priceNaira: planDetails.priceNaira,
      isTrial,
      status: isTrial ? "active" : "pending",
      trialEndDate: isTrial ? subscriptionEndDate.toISOString() : undefined,
    })
  } catch (error) {
    console.error("[v0] Registration error:", error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "An error occurred during registration" },
      { status: 500 },
    )
  }
}

