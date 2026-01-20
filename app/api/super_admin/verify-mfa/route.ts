import { NextResponse } from "next/server"
import { jwtVerify } from "jose"
import { createSuperAdminSession } from "@/lib/super-admin-auth"
import { createAdminClient } from "@/lib/supabase/server"

const MFA_SECRET = new TextEncoder().encode(
  process.env.MFA_SECRET || process.env.SUPABASE_JWT_SECRET || "mfa-secret-key-change-in-production",
)

// Simple time-based verification (can be replaced with proper TOTP like Google Authenticator)
function verifyMFACode(code: string): boolean {
  // For demo/development: accept code that matches last 6 digits of current timestamp
  // In production, use proper TOTP library like 'otpauth' or integrate with services like Twilio Authy
  
  const expectedCode = Math.floor(Date.now() / 30000) % 1000000
  const providedCode = parseInt(code, 10)
  
  // Allow 30-second window before and after
  const currentWindow = Math.floor(Date.now() / 30000)
  const validCodes = [
    (currentWindow - 1) % 1000000,
    currentWindow % 1000000,
    (currentWindow + 1) % 1000000,
  ]
  
  return validCodes.includes(providedCode)
}

export async function POST(request: Request) {
  try {
    const { sessionToken, code } = await request.json()

    console.log("[v0] MFA verification attempt")

    if (!sessionToken || !code) {
      return NextResponse.json({ error: "Session token and code are required" }, { status: 400 })
    }

    // Verify session token
    let payload: any
    try {
      const verified = await jwtVerify(sessionToken, MFA_SECRET)
      payload = verified.payload
    } catch (error) {
      console.log("[v0] Invalid or expired session token:", error)
      return NextResponse.json({ error: "Session expired. Please login again." }, { status: 401 })
    }

    const { userId, email, superAdminId } = payload

    // Verify MFA code
    const isValidCode = verifyMFACode(code)

    const adminClient = createAdminClient()

    if (!isValidCode) {
      console.log("[v0] Invalid MFA code provided")
      
      // Log failed MFA attempt
      await adminClient.from("staff_activity_logs").insert({
        user_id: userId,
        staff_name: email,
        staff_email: email,
        staff_role: "super_admin",
        action: "Failed MFA Verification",
        action_category: "authentication",
        details: {
          reason: "Invalid code",
        },
        is_platform_level: true,
      })

      return NextResponse.json({ error: "Invalid verification code" }, { status: 401 })
    }

    // Get super admin details
    const { data: superAdmin } = await adminClient
      .from("super_admins")
      .select("*")
      .eq("id", superAdminId)
      .single()

    if (!superAdmin) {
      return NextResponse.json({ error: "Super admin not found" }, { status: 404 })
    }

    // Create super admin session
    await createSuperAdminSession({
      superAdminId: superAdmin.id,
      userId: userId,
      email: superAdmin.email,
      fullName: superAdmin.full_name,
      role: superAdmin.role,
    })

    // Update last login
    await adminClient
      .from("super_admins")
      .update({
        last_login: new Date().toISOString(),
      })
      .eq("id", superAdmin.id)

    // Log successful MFA verification
    await adminClient.from("staff_activity_logs").insert({
      user_id: userId,
      staff_name: superAdmin.full_name,
      staff_email: superAdmin.email,
      staff_role: "super_admin",
      action: "MFA Verification Success",
      action_category: "authentication",
      details: {
        login_method: "super_admin_portal",
        mfa_enabled: true,
      },
      is_platform_level: true,
    })

    console.log("[v0] MFA verification successful for:", superAdmin.email)

    return NextResponse.json({
      success: true,
      superAdmin: {
        id: superAdmin.id,
        name: superAdmin.full_name,
        email: superAdmin.email,
        role: superAdmin.role,
      },
    })
  } catch (error: any) {
    console.error("[v0] MFA verification error:", error)
    return NextResponse.json({ error: "Internal server error. Please try again." }, { status: 500 })
  }
}
