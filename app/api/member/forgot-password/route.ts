import { type NextRequest, NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import crypto from "crypto"

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient()
    const { memberId, email } = await req.json()

    const { data: member, error } = await supabase
      .from("members")
      .select("*, organizations(name, slug)")
      .eq("member_id", memberId)
      .eq("email", email)
      .single()

    if (error || !member) {
      return NextResponse.json({ success: true })
    }

    const token = crypto.randomBytes(32).toString("hex")
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000) // 1 hour

    await supabase
      .from("members")
      .update({
        verification_token: token,
      })
      .eq("id", member.id)

    const resetLink = `${process.env.NEXT_PUBLIC_SITE_URL}/member/reset-password?token=${token}&memberId=${memberId}`

    console.log("[v0] Password Reset Email")
    console.log("To:", email)
    console.log("Member:", member.full_name)
    console.log("Member ID:", memberId)
    console.log("Reset Link:", resetLink)
    console.log("Expires:", expiresAt.toLocaleString())

    // TODO: Integrate with email service (Resend, SendGrid, etc.)

    return NextResponse.json({ success: true })
  } catch (error: any) {
    console.error("Forgot password error:", error)
    return NextResponse.json({ error: "Failed to process request" }, { status: 500 })
  }
}
