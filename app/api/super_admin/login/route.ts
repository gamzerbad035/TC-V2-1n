import { NextResponse } from "next/server"
import { createClient, createAdminClient } from "@/lib/supabase/server"
import { createSuperAdminSession } from "@/lib/super-admin-auth"
import { SignJWT } from "jose"

const MFA_SECRET = new TextEncoder().encode(
  process.env.MFA_SECRET || process.env.SUPABASE_JWT_SECRET || "mfa-secret-key-change-in-production",
)

export async function POST(request: Request) {
  try {
    const { email, password } = await request.json()

    console.log("[v0] Super admin login attempt:", { email })

    if (!email || !password) {
      return NextResponse.json({ error: "Email and password are required" }, { status: 400 })
    }

    // Authenticate with Supabase Auth
    const supabase = await createClient()
    const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
      email: email.toLowerCase().trim(),
      password,
    })

    if (authError || !authData.user) {
      console.log("[v0] Authentication failed:", authError?.message)
      
      // Log failed attempt
      const adminClient = createAdminClient()
      await adminClient.from("staff_activity_logs").insert({
        staff_name: email,
        staff_email: email,
        staff_role: "super_admin",
        action: "Failed Login Attempt",
        action_category: "authentication",
        details: {
          reason: "Invalid credentials",
          email,
        },
        is_platform_level: true,
      })

      return NextResponse.json({ error: "Invalid email or password" }, { status: 401 })
    }

    // Verify user is a super admin
    const adminClient = createAdminClient()
    const { data: superAdmin, error: superAdminError } = await adminClient
      .from("super_admins")
      .select("*")
      .eq("user_id", authData.user.id)
      .single()

    if (superAdminError || !superAdmin) {
      console.log("[v0] User is not a super admin:", authData.user.email)
      
      // Sign out the user
      await supabase.auth.signOut()
      
      // Log unauthorized attempt
      await adminClient.from("staff_activity_logs").insert({
        user_id: authData.user.id,
        staff_name: authData.user.email || email,
        staff_email: authData.user.email || email,
        staff_role: "unauthorized",
        action: "Unauthorized Super Admin Access Attempt",
        action_category: "security",
        details: {
          reason: "Not in super_admins table",
          attempted_email: email,
        },
        is_platform_level: true,
      })

      return NextResponse.json(
        { error: "Unauthorized: You do not have super admin privileges" },
        { status: 403 },
      )
    }

    // Check if super admin account is active
    if (superAdmin.status !== "active") {
      console.log("[v0] Super admin account is not active:", superAdmin.status)
      
      await adminClient.from("staff_activity_logs").insert({
        user_id: authData.user.id,
        staff_name: superAdmin.full_name,
        staff_email: superAdmin.email,
        staff_role: "super_admin",
        action: "Login Attempt - Inactive Account",
        action_category: "authentication",
        details: {
          status: superAdmin.status,
        },
        is_platform_level: true,
      })

      return NextResponse.json(
        { error: `Account is ${superAdmin.status}. Contact system administrator.` },
        { status: 403 },
      )
    }

    // Check if MFA is enabled (optional - can be configured later)
    const mfaEnabled = process.env.SUPER_ADMIN_MFA_ENABLED === "true"
    
    if (mfaEnabled) {
      // Generate temporary session token for MFA verification
      const sessionToken = await new SignJWT({ 
        userId: authData.user.id, 
        email: superAdmin.email,
        superAdminId: superAdmin.id,
      })
        .setProtectedHeader({ alg: "HS256" })
        .setExpirationTime("10m") // 10 minutes to complete MFA
        .sign(MFA_SECRET)

      console.log("[v0] MFA required for super admin:", superAdmin.email)

      // Log MFA challenge
      await adminClient.from("staff_activity_logs").insert({
        user_id: authData.user.id,
        staff_name: superAdmin.full_name,
        staff_email: superAdmin.email,
        staff_role: "super_admin",
        action: "MFA Challenge Issued",
        action_category: "authentication",
        is_platform_level: true,
      })

      return NextResponse.json({
        requiresMFA: true,
        sessionToken,
      })
    }

    // No MFA required - create session directly
    await createSuperAdminSession({
      superAdminId: superAdmin.id,
      userId: authData.user.id,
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

    // Log successful login
    await adminClient.from("staff_activity_logs").insert({
      user_id: authData.user.id,
      staff_name: superAdmin.full_name,
      staff_email: superAdmin.email,
      staff_role: "super_admin",
      action: "Super Admin Login",
      action_category: "authentication",
      details: {
        login_method: "super_admin_portal",
        mfa_enabled: false,
      },
      is_platform_level: true,
    })

    console.log("[v0] Super admin login successful:", superAdmin.email)

    return NextResponse.json({
      success: true,
      requiresMFA: false,
      superAdmin: {
        id: superAdmin.id,
        name: superAdmin.full_name,
        email: superAdmin.email,
        role: superAdmin.role,
      },
    })
  } catch (error: any) {
    console.error("[v0] Super admin login error:", error)
    return NextResponse.json({ error: "Internal server error. Please try again." }, { status: 500 })
  }
}
