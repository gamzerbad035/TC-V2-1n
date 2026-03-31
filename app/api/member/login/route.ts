import { type NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"
import bcrypt from "bcryptjs"

export async function POST(req: NextRequest) {
  try {
    const supabase = createAdminClient()
    const { cooperativeId, email, memberId, password, loginMethod } = await req.json()

    // Validate required fields
    if (!cooperativeId || !password) {
      return NextResponse.json({ error: "Cooperative ID and password are required" }, { status: 400 })
    }

    // Determine login method
    const isEmailLogin = loginMethod === "email" || (!loginMethod && email)
    const isMemberIdLogin = loginMethod === "memberId" || (!loginMethod && memberId && !email)

    if (isEmailLogin && !email) {
      return NextResponse.json({ error: "Email address is required" }, { status: 400 })
    }

    if (isMemberIdLogin && !memberId) {
      return NextResponse.json({ error: "Member ID is required" }, { status: 400 })
    }

    // Find cooperative
    const { data: org, error: orgError } = await supabase
      .from("organizations")
      .select("id, cooperative_id, name, slug, status")
      .eq("cooperative_id", cooperativeId.trim().toUpperCase())
      .maybeSingle()

    if (orgError || !org) {
      return NextResponse.json({ error: "Cooperative not found. Please verify your Cooperative ID." }, { status: 404 })
    }

    if (org.status !== "active" && org.status !== "approved") {
      return NextResponse.json(
        { error: `This cooperative is currently ${org.status}. Please contact your administrator.` },
        { status: 403 },
      )
    }

    // Find member based on login method
    let member = null
    let memberError = null

    if (isEmailLogin) {
      const result = await supabase
        .from("members")
        .select("*")
        .eq("email", email.trim().toLowerCase())
        .eq("organization_id", org.id)
        .maybeSingle()
      
      member = result.data
      memberError = result.error
    } else if (isMemberIdLogin) {
      const result = await supabase
        .from("members")
        .select("*")
        .eq("member_id", memberId.trim().toUpperCase())
        .eq("organization_id", org.id)
        .maybeSingle()
      
      member = result.data
      memberError = result.error
    }

    if (memberError || !member) {
      const identifier = isEmailLogin ? "email" : "Member ID"
      return NextResponse.json({ 
        error: `Invalid credentials. Please check your ${identifier} and password.` 
      }, { status: 401 })
    }

    if (member.organization_id !== org.id) {
      return NextResponse.json({ error: "You are not authorized to access this cooperative." }, { status: 403 })
    }

    if (member.status !== "active" && member.status !== "approved") {
      return NextResponse.json(
        { error: `Your account is ${member.status}. Please contact your administrator.` },
        { status: 403 },
      )
    }

    // Check if account is locked
    if (member.locked_until && new Date(member.locked_until) > new Date()) {
      return NextResponse.json({ error: "Account is temporarily locked. Please try again later." }, { status: 423 })
    }

    // Validate password
    let isValidPassword = false
    if (member.temporary_password && !member.password_changed) {
      isValidPassword = password === member.temporary_password
    } else if (member.password_hash) {
      isValidPassword = await bcrypt.compare(password, member.password_hash)
    }

    if (!isValidPassword) {
      const newAttempts = (member.login_attempts || 0) + 1
      const updates: Record<string, unknown> = { login_attempts: newAttempts }

      if (newAttempts >= 5) {
        updates.locked_until = new Date(Date.now() + 30 * 60 * 1000).toISOString()
      }

      await supabase.from("members").update(updates).eq("id", member.id)

      return NextResponse.json({ error: `Invalid password. ${5 - newAttempts} attempts remaining.` }, { status: 401 })
    }

    // Reset login attempts and update last login
    await supabase
      .from("members")
      .update({
        login_attempts: 0,
        locked_until: null,
        last_login: new Date().toISOString(),
      })
      .eq("id", member.id)

    const expiresAt = Date.now() + 7 * 24 * 60 * 60 * 1000 // 7 days
    const session = {
      memberId: member.member_id,
      memberDbId: member.id,
      organizationId: org.id,
      organizationName: org.name,
      cooperativeId: org.cooperative_id,
      email: member.email,
      fullName: member.full_name || "",
      expiresAt,
    }

    return NextResponse.json({
      success: true,
      session,
      requirePasswordChange: !member.password_changed,
      redirectUrl: !member.password_changed
        ? `/member/change-password?memberId=${member.member_id}`
        : "/member/dashboard",
      member: {
        id: member.id,
        member_id: member.member_id,
        full_name: member.full_name,
        email: member.email,
        organization: {
          id: org.id,
          name: org.name,
          slug: org.slug,
          cooperative_id: org.cooperative_id,
        },
      },
    })
  } catch (error) {
    console.error("[Member login] Error:", error)
    return NextResponse.json({ error: "Login failed. Please try again." }, { status: 500 })
  }
}
