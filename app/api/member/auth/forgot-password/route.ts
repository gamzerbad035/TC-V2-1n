import { NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"
import { allowAuthRequest, sendMemberAction } from "@/lib/auth-actions"
import { normalizeEmail } from "@/lib/auth-input"
export async function POST(request: Request) {
  try {
    const body = await request.json()
    const email = normalizeEmail(body.email)
    const cooperativeId = typeof body.cooperativeId === "string" ? body.cooperativeId.trim().toUpperCase() : ""
    const memberId = typeof body.memberId === "string" ? body.memberId.trim().toUpperCase() : ""
    if (!email || (!cooperativeId && !memberId)) return NextResponse.json({ error: "Email and Cooperative ID or Member ID are required" }, { status: 400 })
    if (!await allowAuthRequest(`member-recovery:${email}`, 3)) return NextResponse.json({ success: true })
    const admin = createAdminClient()
    let query = admin.from("members").select("id, email, full_name, auth_version").eq("email", email)
    if (cooperativeId) {
      const { data: org } = await admin.from("organizations").select("id").eq("cooperative_id", cooperativeId).maybeSingle()
      if (!org) return NextResponse.json({ success: true })
      query = query.eq("organization_id", org.id)
    } else query = query.eq("member_id", memberId)
    const { data: member } = await query.maybeSingle()
    if (member) await sendMemberAction(member, "reset").catch(() => console.error("Member recovery email could not be delivered"))
    return NextResponse.json({ success: true })
  } catch { return NextResponse.json({ error: "Unable to process recovery request. Try again later." }, { status: 503 }) }
}
