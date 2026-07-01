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

export async function POST(req: NextRequest) {
  try {
    const supabase = createAdminClient()
    const { memberId, email } = await req.json()

    if (!memberId || !email) {
      return NextResponse.json({ success: true }) // Don't reveal validation errors
    }

    const { data: member } = await supabase
      .from("members")
      .select("*, organizations(name, slug, cooperative_id)")
      .eq("member_id", memberId.toUpperCase())
      .eq("email", email.toLowerCase().trim())
      .maybeSingle()

    if (!member) {
      return NextResponse.json({ success: true }) // Don't reveal if member exists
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

    // Send email with temp password via Resend
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://trustcoopapp.com"
    const cooperativeName = member.organizations?.name || "Your Cooperative"
    
    console.log("[v0] Preparing password reset email for:", member.email)
    
    const emailContent = emailTemplates.passwordReset({
      memberName: member.full_name || "Member",
      cooperativeName,
      tempPassword,
      loginUrl: `${siteUrl}/member/login`,
    })

    const emailResult = await sendEmail({
      to: member.email,
      subject: emailContent.subject,
      html: emailContent.html,
      tags: [
        { name: "type", value: "password-reset" },
        { name: "cooperative", value: cooperativeName },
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
    return NextResponse.json({ error: "Failed to process request" }, { status: 500 })
  }
}
