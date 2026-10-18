import { NextResponse } from "next/server"
import bcrypt from "bcryptjs"
import { createAdminClient } from "@/lib/supabase/server"
import { tokenHash } from "@/lib/auth-actions"
import { validPassword } from "@/lib/auth-input"
export async function POST(request: Request) {
  try {
    const { token, purpose, password } = await request.json()
    if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token) || !["verify", "reset"].includes(purpose))
      return NextResponse.json({ error: "Invalid or expired link" }, { status: 400 })
    if (purpose === "reset" && !validPassword(password))
      return NextResponse.json(
        { error: "Use 8–72 characters with uppercase, lowercase, a number and a symbol" },
        { status: 400 },
      )
    const { data, error } = await createAdminClient().rpc("consume_member_auth_action", {
      action_hash: tokenHash(token),
      action_purpose: purpose,
      new_password_hash: purpose === "reset" ? await bcrypt.hash(password, 12) : null,
    })
    if (error) throw error
    if (!data)
      return NextResponse.json(
        { error: "This link is invalid, expired, or already used. Request a new one." },
        { status: 400 },
      )
    return NextResponse.json({ success: true })
  } catch {
    return NextResponse.json({ error: "Unable to complete request" }, { status: 503 })
  }
}
