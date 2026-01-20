import { type NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"
import { createMemberSession, getMemberSession } from "@/lib/member-auth"
import bcrypt from "bcryptjs"

export async function POST(request: NextRequest) {
  try {
    const { currentPassword, newPassword } = await request.json()

    if (!currentPassword || !newPassword) {
      return NextResponse.json({ error: "All fields are required" }, { status: 400 })
    }

    if (newPassword.length < 6) {
      return NextResponse.json({ error: "New password must be at least 6 characters" }, { status: 400 })
    }

    const session = await getMemberSession()

    if (!session) {
      return NextResponse.json({ error: "Session expired. Please login again." }, { status: 401 })
    }

    const supabase = createAdminClient()

    // Get member using session memberId
    const { data: member, error: memberError } = await supabase
      .from("members")
      .select("*, organizations(id, name, slug, cooperative_id)")
      .eq("id", session.memberId)
      .single()

    if (memberError || !member) {
      console.error("[Change Password] Member not found:", session.memberId, memberError)
      return NextResponse.json({ error: "Member not found. Please login again." }, { status: 404 })
    }

    if (!member.temporary_password || member.password_changed) {
      return NextResponse.json(
        {
          error: "Password change not required. You can update your password in profile settings.",
        },
        { status: 400 },
      )
    }

    // Verify current password (temporary password)
    if (currentPassword !== member.temporary_password) {
      return NextResponse.json({ error: "Current password is incorrect" }, { status: 401 })
    }

    // Hash new password
    const newPasswordHash = await bcrypt.hash(newPassword, 12)

    // Update password and clear temporary password
    const { error: updateError } = await supabase
      .from("members")
      .update({
        password_hash: newPasswordHash,
        temporary_password: null,
        password_changed: true,
      })
      .eq("id", member.id)

    if (updateError) {
      console.error("[Change Password] Update failed:", updateError)
      return NextResponse.json({ error: "Failed to update password" }, { status: 500 })
    }

    // Refresh session
    const org = member.organizations as any
    await createMemberSession({
      memberId: member.id,
      memberPublicId: member.member_id,
      organizationId: org.id,
      organizationName: org.name,
      cooperativeId: org.cooperative_id,
      email: member.email,
      fullName: member.full_name || `${member.first_name} ${member.last_name}`,
      status: member.status,
    })

    // Check if profile needs completion
    const requireProfileCompletion = !member.address || !member.date_of_birth

    console.log("[Change Password] Success for:", member.email)

    return NextResponse.json({
      success: true,
      requireProfileCompletion,
      redirectUrl: requireProfileCompletion ? "/member/complete-profile" : "/member/dashboard",
    })
  } catch (error) {
    console.error("[Change Password] Error:", error)
    return NextResponse.json({ error: "An error occurred" }, { status: 500 })
  }
}
