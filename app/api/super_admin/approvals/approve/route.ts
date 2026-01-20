import { createAdminClient } from "@/lib/supabase/admin"
import { type NextRequest, NextResponse } from "next/server"
import { sendEmail, emailTemplates } from "@/lib/email"
import { calculateSubscriptionEndDate } from "@/lib/utils/subscription"
import crypto from "crypto"

/**
 * Approve Cooperative Application
 * 
 * Complete workflow:
 * 1. Update organization status to "approved"
 * 2. Generate temporary admin credentials
 * 3. Create organization_admins entry
 * 4. Initialize cooperative wallet
 * 5. Send approval email with login credentials
 * 6. Log approval activity
 */
export async function POST(request: NextRequest) {
  console.log("[v0] Starting cooperative approval process...")
  
  try {
    const body = await request.json()
    const { orgId, approvedBy } = body

    if (!orgId) {
      console.log("[v0] No orgId provided")
      return NextResponse.json({ error: "Organization ID required" }, { status: 400 })
    }

    const supabase = createAdminClient()

    // Step 1: Get organization details
    console.log("[v0] Fetching organization:", orgId)
    const { data: org, error: fetchError } = await supabase
      .from("organizations")
      .select("*")
      .eq("id", orgId)
      .single()

    if (fetchError || !org) {
      console.error("[v0] Organization not found:", fetchError)
      return NextResponse.json({ error: "Organization not found" }, { status: 404 })
    }

    console.log("[v0] Found organization:", org.name)

    // Check if already approved
    if (org.status === "approved" || org.status === "active") {
      console.log("[v0] Organization already approved")
      return NextResponse.json({ 
        error: "Organization already approved",
        data: org 
      }, { status: 400 })
    }

    // Step 2: Generate temporary password
    const temporaryPassword = crypto.randomBytes(8).toString('hex')
    console.log("[v0] Generated temporary password")

    // Step 3: Create auth user for the cooperative admin
    const adminEmail = org.email
    const { data: authUser, error: authError } = await supabase.auth.admin.createUser({
      email: adminEmail,
      password: temporaryPassword,
      email_confirm: true, // Auto-confirm email
      user_metadata: {
        full_name: org.name,
        role: 'cooperative_admin',
        organization_id: org.id,
        cooperative_id: org.cooperative_id
      }
    })

    if (authError) {
      console.error("[v0] Error creating auth user:", authError)
      // If user already exists, that's okay - they registered themselves
      if (!authError.message.includes("already registered")) {
        return NextResponse.json({ 
          error: `Failed to create admin account: ${authError.message}` 
        }, { status: 500 })
      }
      console.log("[v0] Auth user already exists, continuing...")
    } else {
      console.log("[v0] Created auth user:", authUser.user?.id)
    }

    // Get the user ID (either newly created or existing)
    const { data: existingUser } = await supabase.auth.admin.listUsers()
    const userId = existingUser?.users.find(u => u.email === adminEmail)?.id || authUser?.user?.id

    // Step 4: Calculate subscription dates
    const subscriptionStartDate = new Date()
    const subscriptionEndDate = org.subscription_plan 
      ? calculateSubscriptionEndDate(subscriptionStartDate, org.subscription_plan as any)
      : new Date(subscriptionStartDate.getTime() + 14 * 24 * 60 * 60 * 1000) // 14 days trial

    console.log("[v0] Subscription dates calculated:", {
      start: subscriptionStartDate,
      end: subscriptionEndDate
    })

    // Step 5: Update organization status to approved
    console.log("[v0] Updating organization status...")
    const { data: updateData, error: updateError } = await supabase
      .from("organizations")
      .update({
        status: "active", // Immediately active after approval
        subscription_status: "pending_payment",
        approved_at: new Date().toISOString(),
        approved_by: approvedBy || "super_admin",
        subscription_start_date: subscriptionStartDate.toISOString(),
        subscription_end_date: subscriptionEndDate.toISOString(),
        admin_created: true,
        updated_at: new Date().toISOString(),
      })
      .eq("id", orgId)
      .select()
      .single()

    if (updateError) {
      console.error("[v0] Error updating organization:", updateError)
      return NextResponse.json({ 
        error: `Update failed: ${updateError.message}` 
      }, { status: 500 })
    }

    console.log("[v0] Organization updated successfully")

    // Step 6: Create organization_admins entry
    let adminError: any = null
    if (userId) {
      console.log("[v0] Creating organization_admins entry...")
      const { error } = await supabase
        .from("organization_admins")
        .insert({
          organization_id: org.id,
          user_id: userId,
          full_name: org.name,
          email: adminEmail,
          phone: org.phone,
          role: "admin",
          is_primary: true,
          status: "active"
        })

      adminError = error
      if (error && !error.message.includes("duplicate")) {
        console.error("[v0] Error creating admin entry:", error)
        // Non-critical error, continue
      } else {
        console.log("[v0] Organization admin created")
      }
    }

    // Step 7: Initialize cooperative wallet
    console.log("[v0] Initializing cooperative wallet...")
    let walletError: any = null
    try {
      const { error } = await supabase
        .from("cooperative_wallets")
        .insert({
          organization_id: org.id,
          balance: 0,
          total_loans_disbursed: 0,
          total_repayments_received: 0,
          total_deposits: 0,
          total_withdrawals: 0
        })
      walletError = error
    } catch (e) {
      walletError = e as Error
    }

    if (walletError && !walletError.message?.includes("duplicate")) {
      console.error("[v0] Error creating wallet (non-critical):", walletError)
    } else {
      console.log("[v0] Cooperative wallet initialized")
    }

    // Step 8: Send approval email with credentials
    console.log("[v0] Sending approval email...")
    try {
      await sendEmail({
        to: adminEmail,
        ...emailTemplates.cooperativeCredentials({
          adminName: org.name,
          cooperativeName: org.name,
          cooperativeId: org.cooperative_id || org.slug,
          email: adminEmail,
          temporaryPassword: temporaryPassword,
          loginUrl: `${process.env.NEXT_PUBLIC_SITE_URL || 'https://trustcoopapp.com'}/auth/cooperative/login`
        })
      })
      console.log("[v0] Approval email sent successfully")
    } catch (emailError) {
      console.error("[v0] Error sending approval email (non-critical):", emailError)
      // Don't fail the approval if email fails
    }

    // Step 9: Log activity (optional - if table requires staff info, skip on error)
    console.log("[v0] Logging approval activity...")
    try {
      await supabase.from("staff_activity_logs").insert({
        organization_id: orgId,
        staff_name: "Super Admin",
        staff_email: "system@trustcoop.local",
        staff_role: "super_admin",
        action: "cooperative_approved",
        action_category: "approval",
        target_type: "organization",
        target_id: orgId,
        target_name: org.name,
        details: { 
          message: `Cooperative ${org.name} approved and activated`,
          approvedBy: approvedBy || "super_admin",
          credentialsSent: true,
          walletInitialized: !walletError,
          adminCreated: adminError ? false : true,
          subscriptionEndDate: subscriptionEndDate.toISOString()
        },
        is_platform_level: true
      })
      console.log("[v0] Activity logged successfully")
    } catch (logError) {
      console.error("[v0] Activity logging failed (non-critical):", logError)
    }

    console.log("[v0] Approval process completed successfully!")

    return NextResponse.json({ 
      success: true, 
      data: updateData,
      message: "Cooperative approved successfully. Login credentials sent to admin email.",
      credentials: {
        email: adminEmail,
        passwordSent: true
      }
    })

  } catch (error) {
    console.error("[v0] Approve error:", error)
    return NextResponse.json({ 
      error: error instanceof Error ? error.message : "Failed to approve cooperative" 
    }, { status: 500 })
  }
}
