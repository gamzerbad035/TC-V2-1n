import { NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"
import { createStaffSession } from "@/lib/staff-auth"

export async function POST(request: Request) {
  try {
    const { cooperativeId, email, password } = await request.json()

    console.log("[v0] Staff login attempt:", { cooperativeId, email })

    if (!cooperativeId || !email || !password) {
      return NextResponse.json({ error: "All fields are required" }, { status: 400 })
    }

    const adminClient = createAdminClient()
    const searchTerm = cooperativeId.toUpperCase().trim()

    // Find organization by cooperative_id, slug, or name
    const { data: organizations, error: orgError } = await adminClient
      .from("organizations")
      .select("id, name, slug, cooperative_id, status, subscription_status")

    if (orgError) {
      console.log("[v0] Database error:", orgError)
      return NextResponse.json({ error: "Database error. Please try again." }, { status: 500 })
    }

    const organization = organizations?.find(
      (org) =>
        org.cooperative_id?.toUpperCase() === searchTerm ||
        org.slug?.toUpperCase() === searchTerm ||
        org.name?.toUpperCase() === searchTerm,
    )

    if (!organization) {
      return NextResponse.json(
        {
          error: "Cooperative not found",
          message: `Could not find cooperative with ID "${cooperativeId}"`,
          hint: "Please check your Cooperative ID and try again",
        },
        { status: 404 },
      )
    }

    // Check organization status
    const validStatuses = ["approved", "active"]
    if (!validStatuses.includes(organization.status || "")) {
      return NextResponse.json(
        {
          error: "Organization not active",
          message: `The cooperative "${organization.name}" is not active. Status: ${organization.status}`,
        },
        { status: 403 },
      )
    }

    console.log("[v0] Found organization:", organization.name)

    // Find staff member by email
    const { data: staff, error: staffError } = await adminClient
      .from("cooperative_users")
      .select("*")
      .eq("email", email.toLowerCase().trim())
      .eq("organization_id", organization.id)
      .single()

    if (staffError || !staff) {
      return NextResponse.json(
        {
          error: "Invalid credentials",
          message: `No staff member found with email "${email}" in this cooperative`,
        },
        { status: 401 },
      )
    }

    if (staff.status !== "active") {
      return NextResponse.json(
        {
          error: "Account inactive",
          message: "Your account is not active. Please contact your cooperative administrator.",
        },
        { status: 403 },
      )
    }

    console.log("[v0] Found staff:", staff.full_name, "Role:", staff.role)

    // Authenticate with Supabase Auth
    let passwordValid = false

    // Try Supabase auth if user_id exists
    if (staff.user_id) {
      const { createClient } = await import("@/lib/supabase/server")
      const supabase = await createClient()
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.toLowerCase().trim(),
        password,
      })
      if (!signInError) {
        passwordValid = true
      }
    }

    // If Supabase auth doesn't exist, try to create it
    if (!passwordValid) {
      // Try to create auth account
      const { data: newUser, error: createError } = await adminClient.auth.admin.createUser({
        email: email.toLowerCase().trim(),
        password: password,
        email_confirm: true,
        user_metadata: {
          full_name: staff.full_name,
          role: staff.role,
          organization_id: organization.id,
          staff_type: "cooperative_staff",
        },
      })

      if (!createError && newUser.user) {
        // Update staff with user_id
        await adminClient.from("cooperative_users").update({ user_id: newUser.user.id }).eq("id", staff.id)

        passwordValid = true
        console.log("[v0] Created auth account for staff:", newUser.user.id)
      } else if (createError?.message?.includes("already been registered")) {
        // User exists, try signing in
        const { createClient } = await import("@/lib/supabase/server")
        const supabase = await createClient()
        const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
          email: email.toLowerCase().trim(),
          password,
        })

        if (!signInError && signInData.user) {
          passwordValid = true
          // Update user_id if not set
          if (!staff.user_id) {
            await adminClient.from("cooperative_users").update({ user_id: signInData.user.id }).eq("id", staff.id)
          }
        }
      }
    }

    if (!passwordValid) {
      return NextResponse.json(
        {
          error: "Invalid password",
          message: "The password you entered is incorrect. Please try again.",
        },
        { status: 401 },
      )
    }

    // Create staff session
    await createStaffSession({
      staffDbId: staff.id,
      staffUserId: staff.user_id,
      email: staff.email,
      fullName: staff.full_name,
      role: staff.role,
      organizationId: organization.id,
      organizationSlug: organization.slug || organization.cooperative_id || "",
      organizationName: organization.name,
    })

    // Update last login
    await adminClient
      .from("cooperative_users")
      .update({
        last_login: new Date().toISOString(),
        login_count: (staff.login_count || 0) + 1,
      })
      .eq("id", staff.id)

    // Log activity
    await adminClient.from("staff_activity_logs").insert({
      organization_id: organization.id,
      user_id: staff.user_id,
      staff_name: staff.full_name,
      staff_email: staff.email,
      staff_role: staff.role,
      action: "Staff Login",
      action_category: "authentication",
      details: {
        login_method: "staff_portal",
        role: staff.role,
        cooperative_id: organization.cooperative_id,
      },
    })

    console.log("[v0] Login successful for:", staff.email, "Role:", staff.role)

    return NextResponse.json({
      success: true,
      staff: {
        id: staff.id,
        name: staff.full_name,
        email: staff.email,
        role: staff.role,
      },
      organization: {
        id: organization.id,
        name: organization.name,
      },
      redirectUrl: "/staff/dashboard",
    })
  } catch (error: any) {
    console.error("[v0] Staff login error:", error)
    return NextResponse.json({ error: "Internal server error. Please try again." }, { status: 500 })
  }
}
