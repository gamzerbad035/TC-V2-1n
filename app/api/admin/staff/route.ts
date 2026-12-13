import { type NextRequest, NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/server"
import { sendEmail, emailTemplates } from "@/lib/email"

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    const adminClient = createAdminClient()

    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Check if user is super admin
    const { data: superAdmin } = await supabase.from("super_admins").select("*").eq("user_id", user.id).single()

    if (!superAdmin) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { full_name, email, phone, role, password } = await request.json()

    if (!full_name || !email || !password || !role) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 })
    }

    // Create auth user
    const { data: authData, error: authError } = await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    })

    if (authError) {
      return NextResponse.json({ error: authError.message }, { status: 400 })
    }

    // Create staff record in super_admins table
    const { data: staff, error: staffError } = await adminClient
      .from("super_admins")
      .insert({
        user_id: authData.user.id,
        full_name,
        email,
        phone,
        role,
        status: "active",
        created_by: user.id,
      })
      .select()
      .single()

    if (staffError) {
      // Cleanup auth user if staff creation fails
      await adminClient.auth.admin.deleteUser(authData.user.id)
      return NextResponse.json({ error: staffError.message }, { status: 400 })
    }

    // Send email notification to the new super admin
    try {
      const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://coovantaos.com.ng"
      const emailContent = emailTemplates.cooperativeCredentials({
        adminName: full_name,
        cooperativeName: "CoovantaOS Platform",
        cooperativeId: "PLATFORM_ADMIN",
        email: email,
        temporaryPassword: password,
        loginUrl: `${siteUrl}/auth/login`,
      })

      await sendEmail({
        to: email,
        subject: `[CoovantaOS] Administrative Account Created - ${full_name}`,
        html: emailContent.html,
        tags: [
          { name: "type", value: "admin_creation" },
          { name: "role", value: role },
        ],
      })

      console.log("[v0] Administrative notification email sent to:", email)
    } catch (emailError) {
      console.error("[v0] Failed to send administrative notification email:", emailError)
    }

    return NextResponse.json({ staff })
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
