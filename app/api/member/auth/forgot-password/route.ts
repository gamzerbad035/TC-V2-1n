import { type NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"
import { sendEmail, emailTemplates } from "@/lib/email"

function generateTempPassword(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789"
  let result = ""
  for (let i = 0; i < 8; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length))
  }
  return result
}

export async function POST(request: NextRequest) {
  try {
    const { cooperativeId, email } = await request.json()

    if (!cooperativeId || !email) {
      return NextResponse.json({ error: "All fields are required" }, { status: 400 })
    }

    const supabase = createAdminClient()

    // Get organization
    const { data: organization } = await supabase
      .from("organizations")
      .select("id, name")
      .eq("cooperative_id", cooperativeId.trim().toUpperCase())
      .maybeSingle()

    if (!organization) {
      // Don't reveal if cooperative exists
      return NextResponse.json({ success: true })
    }

    // Get member
    const { data: member } = await supabase
      .from("members")
      .select("id, email, full_name")
      .eq("organization_id", organization.id)
      .eq("email", email.toLowerCase().trim())
      .maybeSingle()

    if (!member) {
      // Don't reveal if member exists
      return NextResponse.json({ success: true })
    }

    // Generate temporary password
    const tempPassword = generateTempPassword()

    // Update member with temp password
    await supabase
      .from("members")
      .update({
        temporary_password: tempPassword,
        password_changed: false,
      })
      .eq("id", member.id)

    // Send email with temp password using Resend via sendEmail utility
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://trustcoopapp.com"
    
    console.log("[v0] Preparing password reset email for:", member.email)
    
    const emailContent = emailTemplates.passwordReset({
      memberName: member.full_name || "Member",
      cooperativeName: organization.name,
      tempPassword,
      loginUrl: `${siteUrl}/member/login`,
    })

    const emailResult = await sendEmail({
      to: member.email,
      subject: emailContent.subject,
      html: emailContent.html,
      tags: [
        { name: "type", value: "password-reset" },
        { name: "cooperative", value: organization.name },
      ],
    })

    if (!emailResult.success) {
      console.error("[v0] Failed to send password reset email to:", member.email)
      // Still return success to not reveal email status to potential attackers
    } else {
      console.log("[v0] Password reset email sent successfully to:", member.email)
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("[v0] Forgot password error:", error)
    return NextResponse.json({ error: "An error occurred" }, { status: 500 })
  }
}
