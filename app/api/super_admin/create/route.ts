import { type NextRequest, NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { sendEmail, emailTemplates } from "@/lib/email"

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()

    // Verify super admin
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Check if the requester is a super admin
    const { data: currentAdmin } = await supabase
      .from("super_admins")
      .select("*")
      .eq("user_id", user.id)
      .single()

    if (!currentAdmin) {
      return NextResponse.json({ error: "Unauthorized - Super admin only" }, { status: 403 })
    }

    const body = await request.json()
    const { fullName, email, phone, password, role = "admin" } = body

    // Validate required fields
    if (!fullName || !email || !password) {
      return NextResponse.json({ 
        error: "Full name, email, and password are required" 
      }, { status: 400 })
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!emailRegex.test(email)) {
      return NextResponse.json({ error: "Invalid email format" }, { status: 400 })
    }

    // Validate password strength
    if (password.length < 8) {
      return NextResponse.json({ 
        error: "Password must be at least 8 characters" 
      }, { status: 400 })
    }

    const adminClient = createAdminClient()

    // Check if super admin with this email already exists
    const { data: existingAdmin } = await adminClient
      .from("super_admins")
      .select("id")
      .eq("email", email)
      .maybeSingle()

    if (existingAdmin) {
      return NextResponse.json({ 
        error: "A super admin with this email already exists" 
      }, { status: 400 })
    }

    // Create auth user
    const { data: authData, error: authError } = await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        full_name: fullName,
        role: "super_admin",
      },
    })

    if (authError || !authData.user) {
      console.error("[v0] Auth error:", authError)
      return NextResponse.json({ 
        error: `Failed to create user account: ${authError?.message}` 
      }, { status: 400 })
    }

    console.log("[v0] Super admin auth user created:", authData.user.id)

    // Create super admin record
    const { data: newAdmin, error: adminError } = await adminClient
      .from("super_admins")
      .insert({
        user_id: authData.user.id,
        full_name: fullName,
        email: email,
        phone: phone || null,
        role: role,
        status: "active",
      })
      .select()
      .single()

    if (adminError) {
      // Rollback: delete auth user
      await adminClient.auth.admin.deleteUser(authData.user.id)
      console.error("[v0] Admin record error:", adminError)
      return NextResponse.json({ 
        error: `Failed to create super admin record: ${adminError.message}` 
      }, { status: 400 })
    }

    console.log("[v0] Super admin record created:", newAdmin.id)

    // Send welcome email with credentials
    try {
      const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://trustcoopapp.com"
      
      const emailContent = emailTemplates.superAdminCredentials({
        adminName: fullName,
        email: email,
        temporaryPassword: password,
        loginUrl: `${siteUrl}/auth/super_admin/login`,
      })

      const emailResult = await sendEmail({
        to: email,
        subject: emailContent.subject,
        html: emailContent.html,
        tags: [
          { name: "type", value: "super_admin_welcome" },
        ],
      })

      if (emailResult.success) {
        console.log("[v0] Super admin welcome email sent to:", email)
      } else {
        console.log("[v0] Email service unavailable, credentials logged")
      }
    } catch (emailError) {
      console.error("[v0] Failed to send welcome email:", emailError)
    }

    return NextResponse.json({
      success: true,
      admin: {
        id: newAdmin.id,
        email: email,
        fullName: fullName,
        role: role,
      },
      message: "Super admin created successfully",
    })
  } catch (error) {
    console.error("[v0] Error creating super admin:", error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Internal server error" },
      { status: 500 }
    )
  }
}

// Get all super admins
export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient()

    // Verify super admin
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Check if the requester is a super admin
    const { data: currentAdmin } = await supabase
      .from("super_admins")
      .select("*")
      .eq("user_id", user.id)
      .single()

    if (!currentAdmin) {
      return NextResponse.json({ error: "Unauthorized - Super admin only" }, { status: 403 })
    }

    // Get all super admins
    const { data: admins, error } = await supabase
      .from("super_admins")
      .select("*")
      .order("created_at", { ascending: false })

    if (error) {
      console.error("[v0] Error fetching super admins:", error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ admins })
  } catch (error) {
    console.error("[v0] Error:", error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Internal server error" },
      { status: 500 }
    )
  }
}
