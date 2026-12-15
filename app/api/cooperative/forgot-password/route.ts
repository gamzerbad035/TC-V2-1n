import { cooperativePortalUrl } from "@/lib/cooperative-portal-url";
import { requestTenant } from "@/lib/tenant-host";
import { allowAuthRequest, tokenHash } from "@/lib/auth-actions"
import { siteUrl as getSiteUrl, normalizeEmail } from "@/lib/auth-input"
import { type NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"
import { sendEmail,emailTemplates } from "@/lib/email"
import crypto from "crypto"

export async function POST(request: NextRequest) {
  try {
    const tenant = await requestTenant(request);
    const { cooperativeId, email } = await request.json()

    if (!cooperativeId || !email) {
      return NextResponse.json({ error: "All fields are required" }, { status: 400 })
    }

    const supabase = createAdminClient()
    const normalizedEmail = normalizeEmail(email)
    if (!normalizedEmail || !await allowAuthRequest(`admin-recovery:${normalizedEmail}`, 3)) return NextResponse.json({ success: true })
    const normalizedCoopId = cooperativeId.trim().toUpperCase()

    // Get organization by cooperative_id and email
    const { data: organization, error: orgError } = await supabase
      .from("organizations")
      .select("id, name, email, cooperative_id")
      .eq("cooperative_id", normalizedCoopId)
      .maybeSingle()

    if (orgError) {
      console.error("Database error finding organization:", orgError)
      // Don't reveal database errors
      return NextResponse.json({ success: true })
    }

    if (!organization || (tenant && organization.id !== tenant.id)) {
      // Don't reveal if organization exists - security best practice
      return NextResponse.json({ success: true })
    }

    // Get the organization admin (Supabase Auth user)
    const { data: admin, error: adminError } = await supabase
      .from("organization_admins")
      .select("id, user_id, email, full_name")
      .eq("organization_id", organization.id)
      .eq("email", normalizedEmail)
      .maybeSingle()

    if (adminError) {
      console.error("Database error finding admin:", adminError)
      return NextResponse.json({ success: true })
    }

    if (!admin) {
      return NextResponse.json({ success: true })
    }

    // Generate a secure password reset token
    const resetToken = crypto.randomBytes(32).toString("hex")
    const resetTokenExpiry = new Date(Date.now() + 3600000) // 1 hour from now

    // Store the reset token in the organization_admins table
    const { error: updateError } = await supabase
      .from("organization_admins")
      .update({
        password_reset_token: tokenHash(resetToken),
        password_reset_expires: resetTokenExpiry.toISOString(),
      })
      .eq("id", admin.id)

    if (updateError) {
      console.error("[v0] Error storing reset token:", updateError)
      return NextResponse.json({ error: "Failed to process request" }, { status: 500 })
    }

    // Send password reset email via Resend
    const siteUrl = new URL(await cooperativePortalUrl(organization.id,"/")).origin
    const resetLink = `${siteUrl}/auth/reset-password?token=${resetToken}&email=${encodeURIComponent(normalizedEmail)}`

    // Use the reset link template
    const emailContent = {
      subject: `[CoovantaOS] Password Reset Request - ${organization.name}`,
      html:emailTemplates.passwordReset({name:admin.full_name||"Administrator",resetLink,expiresIn:"1 hour"}).html,
    }

    const emailResult = await sendEmail({
      to: normalizedEmail,
      subject: emailContent.subject,
      html: emailContent.html,
      tags: [
        { name: "type", value: "cooperative-password-reset" },
        { name: "cooperative", value: organization.name },
      ],
    })

    if (!emailResult.success) {
      console.error("Failed to send cooperative password reset email")
      // Still return success to not reveal email status
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Cooperative forgot password error:", error)
    return NextResponse.json({ error: "An error occurred" }, { status: 500 })
  }
}

