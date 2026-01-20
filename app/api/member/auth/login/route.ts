import { type NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"
import { createMemberSession } from "@/lib/member-auth"
import bcrypt from "bcryptjs"

export async function POST(request: NextRequest) {
  try {
    const { cooperativeId, email, password } = await request.json()

    if (!cooperativeId || !email || !password) {
      return NextResponse.json(
        { error: "All fields are required: Cooperative ID, Email, and Password" },
        { status: 400 },
      )
    }

    const supabase = createAdminClient()

    const { data: organization, error: orgError } = await supabase
      .from("organizations")
      .select("id, name, cooperative_id, slug, status, subscription_status")
      .eq("cooperative_id", cooperativeId.trim().toUpperCase())
      .single()

    if (orgError || !organization) {
      console.error("[Member Login] Invalid Cooperative ID:", { cooperativeId, error: orgError })
      return NextResponse.json({ error: "Invalid Cooperative ID" }, { status: 401 })
    }

    if (organization.status !== "active" && organization.status !== "approved") {
      return NextResponse.json({ error: "Cooperative account is not active" }, { status: 401 })
    }

    const { data: member, error: memberError } = await supabase
      .from("members")
      .select("*")
      .eq("email", email.trim().toLowerCase())
      .eq("organization_id", organization.id)
      .single()

    if (memberError || !member) {
      console.error("[Member Login] Member not found:", {
        email,
        organizationId: organization.id,
        error: memberError,
      })
      return NextResponse.json({ error: "Email not registered in this cooperative" }, { status: 401 })
    }

    let passwordValid = false

    if (member.temporary_password && !member.password_changed) {
      passwordValid = password === member.temporary_password
    } else if (member.password_hash) {
      passwordValid = await bcrypt.compare(password, member.password_hash)
    }

    if (!passwordValid) {
      console.error("[Member Login] Invalid password for:", member.email)
      return NextResponse.json({ error: "Incorrect password" }, { status: 401 })
    }

    if (member.status !== "active" && member.status !== "approved") {
      return NextResponse.json(
        { error: "Member account is inactive. Contact your cooperative admin." },
        { status: 401 },
      )
    }

    console.log("[v0] Creating member session with memberId:", member.id)

    console.log("[v0] Member ID being stored in session:", {
      databaseId: member.id,
      publicMemberId: member.member_id,
      email: member.email,
      organizationId: organization.id,
    })

    const session = await createMemberSession({
      memberId: member.id, // This is the database UUID
      memberPublicId: member.member_id,
      organizationId: organization.id,
      organizationName: organization.name,
      cooperativeId: organization.cooperative_id,
      email: member.email,
      fullName: member.full_name || `${member.first_name} ${member.last_name}`,
      status: member.status,
    })

    console.log("[v0] Session created successfully:", {
      sessionMemberId: session.memberId,
      sessionEmail: session.email,
    })

    // Update last login
    await supabase
      .from("members")
      .update({
        last_login: new Date().toISOString(),
      })
      .eq("id", member.id)

    console.log("[Member Login] Success:", {
      memberId: member.id,
      email: member.email,
      cooperative: organization.name,
      hasTemporaryPassword: !!member.temporary_password,
      passwordChanged: member.password_changed,
    })

    const isCooperativeAdded = member.temporary_password && !member.password_changed
    const requireProfileCompletion = !member.address || !member.date_of_birth

    let redirectUrl = "/member/dashboard"
    let requirePasswordChange = false

    if (isCooperativeAdded) {
      requirePasswordChange = true
      redirectUrl = `/member/change-password`
    } else if (requireProfileCompletion) {
      redirectUrl = "/member/complete-profile"
    }

    return NextResponse.json({
      success: true,
      requirePasswordChange,
      requireProfileCompletion: !isCooperativeAdded && requireProfileCompletion,
      memberId: member.id,
      redirectUrl,
    })
  } catch (error) {
    console.error("[Member Login] Unexpected error:", error)
    return NextResponse.json({ error: "An error occurred during login. Please try again." }, { status: 500 })
  }
}
