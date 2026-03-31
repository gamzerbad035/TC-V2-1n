import { type NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"
import { createMemberSession } from "@/lib/member-auth"
import bcrypt from "bcryptjs"

export async function POST(request: NextRequest) {
  try {
    const { cooperativeId, email, memberId, password, loginMethod } = await request.json()

    // Validate required fields
    if (!cooperativeId || !password) {
      return NextResponse.json(
        { error: "Cooperative ID and password are required" },
        { status: 400 },
      )
    }

    // Validate login credentials based on method
    const isEmailLogin = loginMethod === "email" || (!loginMethod && email)
    const isMemberIdLogin = loginMethod === "memberId" || (!loginMethod && memberId && !email)

    if (isEmailLogin && !email) {
      return NextResponse.json(
        { error: "Email address is required" },
        { status: 400 },
      )
    }

    if (isMemberIdLogin && !memberId) {
      return NextResponse.json(
        { error: "Member ID is required" },
        { status: 400 },
      )
    }

    const supabase = createAdminClient()

    // Find the cooperative organization
    const { data: organization, error: orgError } = await supabase
      .from("organizations")
      .select("id, name, cooperative_id, slug, status, subscription_status")
      .eq("cooperative_id", cooperativeId.trim().toUpperCase())
      .maybeSingle()

    if (orgError || !organization) {
      return NextResponse.json({ error: "Invalid Cooperative ID. Please verify and try again." }, { status: 401 })
    }

    if (organization.status !== "active" && organization.status !== "approved") {
      return NextResponse.json({ 
        error: "This cooperative account is not active. Please contact your administrator." 
      }, { status: 401 })
    }

    // Find member based on login method
    let member = null
    let memberError = null

    if (isEmailLogin) {
      const result = await supabase
        .from("members")
        .select("*")
        .eq("email", email.trim().toLowerCase())
        .eq("organization_id", organization.id)
        .maybeSingle()
      
      member = result.data
      memberError = result.error
    } else if (isMemberIdLogin) {
      const result = await supabase
        .from("members")
        .select("*")
        .eq("member_id", memberId.trim().toUpperCase())
        .eq("organization_id", organization.id)
        .maybeSingle()
      
      member = result.data
      memberError = result.error
    }

    if (memberError || !member) {
      const identifier = isEmailLogin ? "email" : "Member ID"
      return NextResponse.json({ 
        error: `No account found with this ${identifier} in ${organization.name}. Please verify your credentials.` 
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
    let passwordValid = false

    if (member.temporary_password && !member.password_changed) {
      // Check temporary password for newly added members
      passwordValid = password === member.temporary_password
    } else if (member.password_hash) {
      // Check hashed password for registered members
      passwordValid = await bcrypt.compare(password, member.password_hash)
    }

    if (!passwordValid) {
      // Increment login attempts
      const newAttempts = (member.login_attempts || 0) + 1
      const updates: Record<string, unknown> = { login_attempts: newAttempts }
      
      // Lock account after 5 failed attempts
      if (newAttempts >= 5) {
        updates.locked_until = new Date(Date.now() + 30 * 60 * 1000).toISOString() // 30 minutes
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

    // Check member status
    if (member.status !== "active" && member.status !== "approved") {
      return NextResponse.json({
        error: `Your membership is currently ${member.status}. Please contact your cooperative administrator.`
      }, { status: 401 })
    }

    // Create session
    const session = await createMemberSession({
      memberId: member.id, // Database UUID
      memberPublicId: member.member_id, // Public member ID (e.g., "MEM001")
      organizationId: organization.id,
      organizationName: organization.name,
      cooperativeId: organization.cooperative_id,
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

    // Determine redirect and required actions
    const isCooperativeAdded = member.temporary_password && !member.password_changed
    const requireProfileCompletion = !member.address || !member.date_of_birth

    let redirectUrl = "/member/dashboard"
    let requirePasswordChange = false

    if (isCooperativeAdded) {
      requirePasswordChange = true
      redirectUrl = "/member/change-password"
    } else if (requireProfileCompletion) {
      redirectUrl = "/member/complete-profile"
    }

    return NextResponse.json({
      success: true,
      requirePasswordChange,
      requireProfileCompletion: !isCooperativeAdded && requireProfileCompletion,
      memberId: member.id,
      redirectUrl,
      member: {
        id: member.id,
        member_id: member.member_id,
        full_name: member.full_name,
        email: member.email,
      }
    })
  } catch (error) {
    console.error("[Member Login] Unexpected error:", error)
    return NextResponse.json({ 
      error: "An error occurred during login. Please try again." 
    }, { status: 500 })
  }
}
