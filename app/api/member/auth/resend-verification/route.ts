import { NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"
import { allowAuthRequest, sendMemberAction } from "@/lib/auth-actions"
import { normalizeEmail } from "@/lib/auth-input"
export async function POST(request: Request) {
  try {
    const { email: input, memberId } = await request.json()
    const email = normalizeEmail(input)
    if (!email || typeof memberId !== "string")
      return NextResponse.json({ error: "Email and Member ID are required" }, { status: 400 })
    if (await allowAuthRequest(`member-verification:${email}`, 3)) {
      const { data } = await createAdminClient()
        .from("members")
        .select("id, email, full_name, auth_version, email_verified")
        .eq("email", email)
        .eq("member_id", memberId.trim().toUpperCase())
        .maybeSingle()
      if (data && !data.email_verified)
        await sendMemberAction(data, "verify").catch(() =>
          console.error("Verification email could not be delivered"),
        )
    }
    return NextResponse.json({ success: true })
  } catch {
    return NextResponse.json({ error: "Try again later" }, { status: 503 })
  }
}
