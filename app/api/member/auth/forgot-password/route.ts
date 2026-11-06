import { NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"
import { allowAuthRequest, sendMemberAction } from "@/lib/auth-actions"
import { normalizeEmail } from "@/lib/auth-input"
export async function POST(request: Request) {
  try {
    const body = await request.json()
    const email = normalizeEmail(body.email)
    const memberId = typeof body.memberId === "string" ? body.memberId.trim().toUpperCase() : ""
    if (!email || !memberId) return NextResponse.json({ error: "Email and Member ID are required" }, { status: 400 })
    if (!await allowAuthRequest(`member-recovery:${email}`, 3)) return NextResponse.json({ success: true })
    const admin = createAdminClient()
    const query = admin.from("members").select("id, email, full_name, auth_version").eq("email", email).eq("member_id", memberId)
    const { data: member } = await query.maybeSingle()
    if (member) await sendMemberAction(member, "reset")
    return NextResponse.json({ success: true })
  } catch { return NextResponse.json({ error: "Unable to process recovery request. Try again later." }, { status: 503 }) }
}
