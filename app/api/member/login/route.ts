import { type NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"
import { createMemberSession } from "@/lib/member-auth"
import bcrypt from "bcryptjs"

// Alternative login route - matches the main auth/login route behavior
export async function POST(req: NextRequest) {
  try {
    const supabase = createAdminClient()
    const { email, memberId, password, loginMethod } = await req.json()

    // Validate required fields
    if (!password) {
      return NextResponse.json({ error: "Password is required" }, { status: 400 })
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

    // Find member based on login method (search across all organizations)
    let member = null
    let memberError = null

    if (isEmailLogin) {
      const result = await supabase
        .from("members")
        .select("*, organizations!inner(id, name, cooperative_id, slug, status, subscription_status)")
        .eq("email", email.trim().toLowerCase())
        .maybeSingle()
      
      member = result.data
      memberError = result.error
    } else if (isMemberIdLogin) {
      const result = await supabase
        .from("members")
        .select("*, organizations!inner(id, name, cooperative_id, slug, status, subscription_status)")
        .eq("member_id", memberId.trim().toUpperCase())
        .maybeSingle()
      
      member = result.data
      memberError = result.error
    }

    if (memberError || !member) {
      const identifier = isEmailLogin ? "email address" : "Member ID"
      return NextResponse.json({ 
        error: `No account found with this ${identifier}. Please verify your credentials or contact your cooperative administrator.` 
      }, { status: 401 })
    }

    // Extract organization from joined data
    const org = member.organizations

    if (!org) {
      return NextResponse.json({ 
        error: "Your cooperative could not be found. Please contact support." 
      }, { status: 401 })
    }

    if (org.status !== "active" && org.status !== "approved") {
      return NextResponse.json({ 
        error: "Your cooperative account is not active. Please contact your administrator." 
      }, { status: 401 })
    }

    // Check member status
    if (member.status !== "active" && member.status !== "approved") {
      return NextResponse.json({
        error: `Your membership is currently ${member.status}. Please contact your cooperative administrator.`
      }, { status: 401 })
    }

    // Check if account is locked
    if (member.locked_until && new Date(member.locked_until) > new Date()) {
      const unlockTime = new Date(member.locked_until)
      const minutesRemaining = Math.ceil((unlockTime.getTime() - Date.now()) / 60000)
      return NextResponse.json({ 
        error: `Account is temporarily locked. Please try again in ${minutesRemaining} minute${minutesRemaining > 1 ? 's' : ''}.` 
      }, { status: 423 })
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

      const remainingAttempts = Math.max(0, 5 - newAttempts)
      if (remainingAttempts > 0) {
        return NextResponse.json({ 
          error: `Incorrect password. ${remainingAttempts} attempt${remainingAttempts > 1 ? 's' : ''} remaining.` 
        }, { status: 401 })
      } else {
        return NextResponse.json({ 
          error: "Account has been locked due to too many failed attempts. Please try again in 30 minutes." 
        }, { status: 423 })
      }
    }

    // Create session
    await createMemberSession({
      memberId: member.id,
      memberPublicId: member.member_id,
      organizationId: org.id,
      organizationName: org.name,
      cooperativeId: org.cooperative_id,
      email: member.email,
      fullName: member.full_name || `${member.first_name || ''} ${member.last_name || ''}`.trim(),
      status: member.status,
    })

    // Reset login attempts and update last login
    await supabase
      .from("members")
      .update({
        login_attempts: 0,
        locked_until: null,
        last_login: new Date().toISOString(),
      })
      .eq("id", member.id)

    const isCooperativeAdded = member.temporary_password && !member.password_changed
    const requireProfileCompletion = !member.address || !member.date_of_birth

    return NextResponse.json({
      success: true,
      requirePasswordChange: isCooperativeAdded,
      requireProfileCompletion: !isCooperativeAdded && requireProfileCompletion,
      redirectUrl: isCooperativeAdded ? "/member/change-password" : "/member/dashboard",
      member: {
        id: member.id,
        member_id: member.member_id,
        full_name: member.full_name,
        email: member.email,
      },
      organization: {
        id: org.id,
        name: org.name,
        slug: org.slug,
        cooperative_id: org.cooperative_id,
      },
    })
  } catch (error) {
    console.error("[Member login] Error:", error)
    return NextResponse.json({ error: "Login failed. Please try again." }, { status: 500 })
  }
}
