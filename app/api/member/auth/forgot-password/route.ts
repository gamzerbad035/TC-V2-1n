import { type NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"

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

    // Send email with temp password using Resend
    const RESEND_API_KEY = process.env.RESEND_API_KEY

    if (RESEND_API_KEY) {
      try {
        await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${RESEND_API_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: "TrustCoop <noreply@trustcoop.com>",
            to: member.email,
            subject: "Password Reset - TrustCoop",
            html: `
              <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
                <h2>Password Reset</h2>
                <p>Hello ${member.full_name || "Member"},</p>
                <p>Your temporary password is:</p>
                <div style="background: #f3f4f6; padding: 16px; border-radius: 8px; text-align: center; margin: 20px 0;">
                  <code style="font-size: 24px; font-weight: bold;">${tempPassword}</code>
                </div>
                <p>Please log in with this password and change it immediately.</p>
                <p>Cooperative: ${organization.name}</p>
                <p>If you didn't request this, please contact your cooperative administrator.</p>
              </div>
            `,
          }),
        })
      } catch (emailError) {
        console.error("Email send error:", emailError)
      }
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Forgot password error:", error)
    return NextResponse.json({ error: "An error occurred" }, { status: 500 })
  }
}
