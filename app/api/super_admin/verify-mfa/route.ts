import { NextResponse } from "next/server"
import { createClient, createAdminClient } from "@/lib/supabase/server"
import { createSuperAdminSession } from "@/lib/super-admin-auth"
import { allowAuthRequest } from "@/lib/auth-actions"
export async function POST(request: Request) {
  try {
    const { factorId, challengeId, code } = await request.json()
    if (typeof code !== "string" || !/^\d{6}$/.test(code))
      return NextResponse.json({ error: "Enter a six-digit authenticator code" }, { status: 400 })
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: "Sign in again" }, { status: 401 })
    if (!(await allowAuthRequest(`mfa:${user.id}`, 10)))
      return NextResponse.json({ error: "Too many attempts. Sign in again later." }, { status: 429 })
    const { data: owner } = await createAdminClient()
      .from("super_admins")
      .select("id, email, full_name, role")
      .eq("user_id", user.id)
      .eq("status", "active")
      .maybeSingle()
    if (!owner) return NextResponse.json({ error: "Unauthorized" }, { status: 403 })
    const { error } = await supabase.auth.mfa.verify({ factorId, challengeId, code })
    if (error)
      return NextResponse.json(
        { error: "Invalid or expired code. Sign in again if the challenge expired." },
        { status: 401 },
      )
    const { data: assurance } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
    if (assurance?.currentLevel !== "aal2")
      return NextResponse.json({ error: "Verification incomplete" }, { status: 403 })
    await createSuperAdminSession({
      superAdminId: owner.id,
      userId: user.id,
      email: owner.email,
      fullName: owner.full_name,
      role: owner.role,
    })
    return NextResponse.json({ success: true })
  } catch {
    return NextResponse.json({ error: "Verification failed" }, { status: 503 })
  }
}
