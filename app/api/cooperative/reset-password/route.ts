import { requestTenant } from "@/lib/tenant-host";
import { tokenHash } from "@/lib/auth-actions"
import { validPassword } from "@/lib/auth-input"
import { type NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"
import bcrypt from "bcryptjs"

export async function POST(request: NextRequest) {
  try {
    const tenant = await requestTenant(request);
    const { token, email, password } = await request.json()

    if (!token || !email || !password) {
      return NextResponse.json({ error: "All fields are required" }, { status: 400 })
    }

    if (!validPassword(password)) {
      return NextResponse.json({ error: "Use 8–72 characters with uppercase, lowercase, a number and a symbol" }, { status: 400 })
    }

    const supabase = createAdminClient()
    const normalizedEmail = email.toLowerCase().trim()

    // Find admin with matching token
    const { data: admin, error: adminError } = await supabase
      .from("organization_admins")
      .select("id, user_id, email, organization_id, password_reset_token, password_reset_expires")
      .eq("email", normalizedEmail)
      .eq("password_reset_token", tokenHash(token))
      .maybeSingle()

    if (adminError) {
      console.error("Database error finding admin:", adminError)
      return NextResponse.json({ error: "Invalid or expired reset link" }, { status: 400 })
    }

    if (!admin) {
      return NextResponse.json({ error: "Invalid or expired reset link" }, { status: 400 })
    }

    if (tenant && admin?.organization_id !== tenant.id) return NextResponse.json({error:"Invalid reset link"},{status:400})
    // Check if token has expired
    if (admin.password_reset_expires) {
      const expiryDate = new Date(admin.password_reset_expires)
      if (expiryDate < new Date()) {
        return NextResponse.json({ error: "Reset link has expired. Please request a new one." }, { status: 400 })
      }
    }

    if (!admin.user_id || !admin.password_reset_expires) return NextResponse.json({ error: "Invalid reset link" }, { status: 400 })
    // Claim the token once, even when requests race. Never allow reuse after an Auth update failure.
    const { data: claimed, error: claimError } = await supabase.from("organization_admins")
      .update({ password_reset_token: null, password_reset_expires: null })
      .eq("id", admin.id).eq("password_reset_token", tokenHash(token))
      .gt("password_reset_expires", new Date().toISOString()).select("id").maybeSingle()
    if (claimError || !claimed) return NextResponse.json({ error: "Invalid or expired reset link" }, { status: 400 })
    // Update password in Supabase Auth
    if (admin.user_id) {
      const { error: authUpdateError } = await supabase.auth.admin.updateUserById(admin.user_id, {
        password: password,
      })

      if (authUpdateError) {
        console.error("Error updating Supabase Auth password:", authUpdateError)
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
      console.error("Error updating admin record:", updateError)
      // Don't fail here since Auth password was updated
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Cooperative reset password error:", error)
    return NextResponse.json({ error: "An error occurred" }, { status: 500 })
  }
}

