import { type NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"
import bcrypt from "bcryptjs"

export async function POST(request: NextRequest) {
  try {
    const { token, email, password } = await request.json()

    if (!token || !email || !password) {
      return NextResponse.json({ error: "All fields are required" }, { status: 400 })
    }

    if (password.length < 6) {
      return NextResponse.json({ error: "Password must be at least 6 characters" }, { status: 400 })
    }

    const supabase = createAdminClient()
    const normalizedEmail = email.toLowerCase().trim()

    console.log("[v0] Cooperative reset password attempt for:", normalizedEmail)

    // Find admin with matching token
    const { data: admin, error: adminError } = await supabase
      .from("organization_admins")
      .select("id, user_id, email, password_reset_token, password_reset_expires")
      .eq("email", normalizedEmail)
      .eq("password_reset_token", token)
      .maybeSingle()

    if (adminError) {
      console.error("[v0] Database error finding admin:", adminError)
      return NextResponse.json({ error: "Invalid or expired reset link" }, { status: 400 })
    }

    if (!admin) {
      console.log("[v0] No admin found with token for:", normalizedEmail)
      return NextResponse.json({ error: "Invalid or expired reset link" }, { status: 400 })
    }

    // Check if token has expired
    if (admin.password_reset_expires) {
      const expiryDate = new Date(admin.password_reset_expires)
      if (expiryDate < new Date()) {
        console.log("[v0] Reset token expired for:", normalizedEmail)
        return NextResponse.json({ error: "Reset link has expired. Please request a new one." }, { status: 400 })
      }
    }

    // Update password in Supabase Auth
    if (admin.user_id) {
      const { error: authUpdateError } = await supabase.auth.admin.updateUserById(admin.user_id, {
        password: password,
      })

      if (authUpdateError) {
        console.error("[v0] Error updating Supabase Auth password:", authUpdateError)
        return NextResponse.json({ error: "Failed to update password" }, { status: 500 })
      }
    }

    // Also update the hashed password in organization_admins if stored there
    const hashedPassword = await bcrypt.hash(password, 10)

    // Clear the reset token and update password
    const { error: updateError } = await supabase
      .from("organization_admins")
      .update({
        password_hash: hashedPassword,
        password_reset_token: null,
        password_reset_expires: null,
      })
      .eq("id", admin.id)

    if (updateError) {
      console.error("[v0] Error updating admin record:", updateError)
      // Don't fail here since Auth password was updated
    }

    console.log("[v0] Password reset successful for:", normalizedEmail)

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("[v0] Cooperative reset password error:", error)
    return NextResponse.json({ error: "An error occurred" }, { status: 500 })
  }
}
