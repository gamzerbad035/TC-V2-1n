import { type NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"
import { sendEmail, emailTemplates } from "@/lib/email"
import crypto from "crypto"

export async function POST(request: NextRequest) {
  try {
    const { cooperativeId, email } = await request.json()

    if (!cooperativeId || !email) {
      return NextResponse.json({ error: "All fields are required" }, { status: 400 })
    }

    const supabase = createAdminClient()
    const normalizedEmail = email.toLowerCase().trim()
    const normalizedCoopId = cooperativeId.trim().toUpperCase()

    console.log("[v0] Cooperative forgot password request for:", normalizedEmail, "CoopID:", normalizedCoopId)

    // Get organization by cooperative_id and email
    const { data: organization, error: orgError } = await supabase
      .from("organizations")
      .select("id, name, email, cooperative_id")
      .eq("cooperative_id", normalizedCoopId)
      .eq("email", normalizedEmail)
      .maybeSingle()

    if (orgError) {
      console.error("[v0] Database error finding organization:", orgError)
      // Don't reveal database errors
      return NextResponse.json({ success: true })
    }

    if (!organization) {
      console.log("[v0] Organization not found for cooperative ID:", normalizedCoopId)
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
      console.error("[v0] Database error finding admin:", adminError)
      return NextResponse.json({ success: true })
    }

    if (!admin) {
      console.log("[v0] Admin not found for organization:", organization.id)
      return NextResponse.json({ success: true })
    }

    // Generate a secure password reset token
    const resetToken = crypto.randomBytes(32).toString("hex")
    const resetTokenExpiry = new Date(Date.now() + 3600000) // 1 hour from now

    // Store the reset token in the organization_admins table
    const { error: updateError } = await supabase
      .from("organization_admins")
      .update({
        password_reset_token: resetToken,
        password_reset_expires: resetTokenExpiry.toISOString(),
      })
      .eq("id", admin.id)

    if (updateError) {
      console.error("[v0] Error storing reset token:", updateError)
      return NextResponse.json({ error: "Failed to process request" }, { status: 500 })
    }

    // Send password reset email via Resend
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://trustcoopapp.com"
    const resetLink = `${siteUrl}/auth/reset-password?token=${resetToken}&email=${encodeURIComponent(normalizedEmail)}`

    console.log("[v0] Preparing cooperative password reset email for:", normalizedEmail)

    // Use the reset link template
    const emailContent = {
      subject: `[TrustCoop] Password Reset Request - ${organization.name}`,
      html: `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <title>Password Reset</title>
        </head>
        <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px; background-color: #f5f5f5;">
          <div style="background: linear-gradient(135deg, #000080 0%, #1a1a6b 100%); padding: 30px; border-radius: 12px 12px 0 0; text-align: center;">
            <h1 style="color: white; margin: 0; font-size: 24px;">Password Reset Request</h1>
            <p style="color: rgba(255,255,255,0.9); margin: 10px 0 0 0;">${organization.name}</p>
          </div>
          
          <div style="background: #ffffff; padding: 30px; border: 1px solid #e5e7eb; border-top: none;">
            <p style="margin: 0 0 20px 0; font-size: 16px;">Dear <strong>${admin.full_name || "Administrator"}</strong>,</p>
            
            <p style="margin: 0 0 20px 0;">You requested a password reset for your cooperative administrator account.</p>
            
            <div style="text-align: center; margin: 30px 0;">
              <a href="${resetLink}" style="display: inline-block; background: #000080; color: white; padding: 14px 28px; border-radius: 8px; text-decoration: none; font-weight: 600; font-size: 16px;">Reset My Password</a>
            </div>
            
            <div style="background: #fef3c7; padding: 15px; border-radius: 8px; border-left: 4px solid #f59e0b; margin: 20px 0;">
              <p style="margin: 0; color: #92400e;"><strong>Security Notice:</strong> This link will expire in 1 hour. If you did not request this reset, please ignore this email.</p>
            </div>
            
            <p style="margin: 20px 0 0 0; font-size: 14px; color: #6b7280;">
              If the button doesn't work, copy and paste this link into your browser:<br>
              <a href="${resetLink}" style="color: #000080; word-break: break-all;">${resetLink}</a>
            </p>
          </div>
          
          <div style="background: #f3f4f6; padding: 20px; border-radius: 0 0 12px 12px; text-align: center; border: 1px solid #e5e7eb; border-top: none;">
            <p style="margin: 0; color: #6b7280; font-size: 14px;">This is an automated notification from TrustCoop</p>
            <p style="margin: 10px 0 0 0; color: #9ca3af; font-size: 12px;">&copy; ${new Date().getFullYear()} TrustCoop. All rights reserved.</p>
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
      console.error("[v0] Failed to send cooperative password reset email to:", normalizedEmail)
      // Still return success to not reveal email status
    } else {
      console.log("[v0] Cooperative password reset email sent successfully to:", normalizedEmail)
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("[v0] Cooperative forgot password error:", error)
    return NextResponse.json({ error: "An error occurred" }, { status: 500 })
  }
}
