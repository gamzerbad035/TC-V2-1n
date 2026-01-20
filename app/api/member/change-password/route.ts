import { type NextRequest, NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import bcrypt from "bcryptjs"

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient()
    const { memberId, currentPassword, newPassword } = await req.json()

    const { data: member, error } = await supabase.from("members").select("*").eq("member_id", memberId).single()

    if (error || !member) {
      return NextResponse.json({ error: "Member not found" }, { status: 404 })
    }

    let isValidPassword = false

    // Check if member is using temporary password
    if (member.temporary_password && !member.password_changed) {
      isValidPassword = currentPassword === member.temporary_password
    }
    // Check if member has set a password already
    else if (member.password_hash) {
      isValidPassword = await bcrypt.compare(currentPassword, member.password_hash)
    } else {
      return NextResponse.json({ error: "No password set for this account" }, { status: 400 })
    }

    if (!isValidPassword) {
      return NextResponse.json({ error: "Current password is incorrect" }, { status: 401 })
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10)

    const { error: updateError } = await supabase
      .from("members")
      .update({
        password_hash: hashedPassword,
        password_changed: true,
        temporary_password: null,
      })
      .eq("id", member.id)

    if (updateError) {
      throw updateError
    }

    return NextResponse.json({ success: true })
  } catch (error: any) {
    console.error("Password change error:", error)
    return NextResponse.json({ error: "Failed to change password" }, { status: 500 })
  }
}
