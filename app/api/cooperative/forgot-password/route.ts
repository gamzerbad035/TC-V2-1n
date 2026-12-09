import { cooperativePortalUrl } from "@/lib/cooperative-portal-url";
import { requestTenant } from "@/lib/tenant-host";
import { allowAuthRequest, tokenHash } from "@/lib/auth-actions"
import { siteUrl as getSiteUrl, normalizeEmail } from "@/lib/auth-input"
import { type NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"
import { sendEmail } from "@/lib/email"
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
      html: `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <title>Password Reset</title>
        </head>
        <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px; background-color: #f5f5f5;">
          <div style="background: linear-gradient(135deg, #0055E7 0%, #062363 100%); padding: 30px; border-radius: 12px 12px 0 0; text-align: center;">
            <h1 style="color: white; margin: 0; font-size: 24px;">Password Reset Request</h1>
            <p style="color: rgba(255,255,255,0.9); margin: 10px 0 0 0;">${organization.name}</p>
          </div>
          
          <div style="background: #ffffff; padding: 30px; border: 1px solid #e5e7eb; border-top: none;">
            <p style="margin: 0 0 20px 0; font-size: 16px;">Dear <strong>${admin.full_name || "Administrator"}</strong>,</p>
            
            <p style="margin: 0 0 20px 0;">You requested a password reset for your cooperative administrator account.</p>
            
            <div style="text-align: center; margin: 30px 0;">
              <a href="${resetLink}" style="display: inline-block; background: #0055E7; color: white; padding: 14px 28px; border-radius: 8px; text-decoration: none; font-weight: 600; font-size: 16px;">Reset My Password</a>
            </div>
            
            <div style="background: #fef3c7; padding: 15px; border-radius: 8px; border-left: 4px solid #f59e0b; margin: 20px 0;">
              <p style="margin: 0; color: #92400e;"><strong>Security Notice:</strong> This link will expire in 1 hour. If you did not request this reset, please ignore this email.</p>
            </div>
            
            <p style="margin: 20px 0 0 0; font-size: 14px; color: #6b7280;">
              If the button doesn't work, copy and paste this link into your browser:<br>
              <a href="${resetLink}" style="color: #0055E7; word-break: break-all;">${resetLink}</a>
            </p>
          </div>
          
          <div style="background: #f3f4f6; padding: 20px; border-radius: 0 0 12px 12px; text-align: center; border: 1px solid #e5e7eb; border-top: none;">
            <p style="margin: 0; color: #6b7280; font-size: 14px;">This is an automated notification from CoovantaOS</p>
            <p style="margin: 10px 0 0 0; color: #9ca3af; font-size: 12px;">&copy; ${new Date().getFullYear()} CoovantaOS. All rights reserved.</p>
          </div>
        </body>
        </html>
      `,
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

