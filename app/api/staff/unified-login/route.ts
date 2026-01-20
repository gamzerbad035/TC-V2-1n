import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/server"

export async function POST(request: Request) {
  try {
    const { cooperativeId, email, password } = await request.json()

    console.log("[v0] Unified staff login attempt:", { cooperativeId, email })

    if (!cooperativeId || !email || !password) {
      return NextResponse.json({ error: "All fields are required" }, { status: 400 })
    }

    const supabase = await createClient()
    const adminClient = createAdminClient()

    const searchTerm = cooperativeId.toUpperCase().trim()

    // Find organization
    const { data: organizations, error: orgError } = await supabase
      .from("organizations")
      .select("id, name, slug, cooperative_id, status")

    if (orgError) {
      console.log("[v0] Database error:", orgError)
      return NextResponse.json({ error: "Database error. Please try again." }, { status: 500 })
    }

    const organization = organizations?.find(
      (org) =>
        org.cooperative_id?.toUpperCase() === searchTerm ||
        org.slug?.toUpperCase() === searchTerm ||
        org.name?.toUpperCase().includes(searchTerm),
    )

    if (!organization) {
      const availableOrgs = organizations
        ?.map((o) => {
          const id = o.cooperative_id || o.slug
          return `${o.name} (ID: ${id})`
        })
        .join(", ")

      return NextResponse.json(
        {
          error: "Cooperative not found",
          message: `Could not find cooperative with ID "${cooperativeId}". Available cooperatives: ${availableOrgs || "None"}`,
          hint: "Please use the Cooperative ID shown in your admin dashboard",
        },
        { status: 404 },
      )
    }

    const validStatuses = ["approved", "active", "pending"]
    if (!validStatuses.includes(organization.status || "")) {
      return NextResponse.json(
        {
          error: "Organization inactive",
          message: `The cooperative "${organization.name}" has status: ${organization.status}. Please contact support.`,
        },
        { status: 403 },
      )
    }

    console.log("[v0] Found organization:", organization.name)

    // Find staff member
    const { data: staff, error: staffError } = await supabase
      .from("cooperative_users")
      .select("*")
      .eq("email", email.toLowerCase().trim())
      .eq("organization_id", organization.id)
      .single()

    if (staffError || !staff) {
      return NextResponse.json(
        {
          error: "Invalid credentials",
          message: `No staff member found with email "${email}" in cooperative "${organization.name}"`,
        },
        { status: 401 },
      )
    }

    if (staff.status !== "active") {
      return NextResponse.json(
        { error: "Account inactive", message: "Your account is not active. Please contact your administrator." },
        { status: 403 },
      )
    }

    console.log("[v0] Found staff:", staff.full_name, "Role:", staff.role)

    const { data: authData, error: signInError } = await supabase.auth.signInWithPassword({
      email: email.toLowerCase().trim(),
      password,
    })

    if (signInError) {
      console.log("[v0] Sign in error:", signInError.message)

      // Try to create account if it doesn't exist
      if (signInError.message.includes("Invalid login credentials")) {
        console.log("[v0] Attempting to create auth account")
        const { data: newUser, error: createError } = await adminClient.auth.admin.createUser({
          email: email.toLowerCase().trim(),
          password: password,
          email_confirm: true,
          user_metadata: {
            full_name: staff.full_name,
            role: staff.role,
            organization_id: organization.id,
          },
        })

        if (createError) {
          console.log("[v0] Failed to create auth account:", createError.message)
          return NextResponse.json(
            {
              error: "Authentication setup required",
              message:
                "Your account needs to be set up. Please contact your administrator to complete your account setup.",
            },
            { status: 500 },
          )
        }

        // Update staff with user_id
        await supabase.from("cooperative_users").update({ user_id: newUser.user?.id }).eq("id", staff.id)

        // Sign in again with the new account
        const { error: newSignInError } = await supabase.auth.signInWithPassword({
          email: email.toLowerCase().trim(),
          password,
        })

        if (newSignInError) {
          console.log("[v0] Sign in after create failed:", newSignInError.message)
          return NextResponse.json({ error: "Authentication failed. Please try logging in again." }, { status: 401 })
        }
      } else {
        return NextResponse.json({ error: "Invalid password. Please check your credentials." }, { status: 401 })
      }
    }

    const { data: updatedAuthData } = await supabase.auth.getUser()
    if (updatedAuthData.user) {
      await supabase
        .from("cooperative_users")
        .update({
          user_id: updatedAuthData.user.id,
          last_login: new Date().toISOString(),
          login_count: (staff.login_count || 0) + 1,
        })
        .eq("id", staff.id)

      console.log("[v0] Updated staff user_id to:", updatedAuthData.user.id)
    }

    // Log activity
    try {
      await supabase.from("staff_activity_logs").insert({
        organization_id: organization.id,
        user_id: updatedAuthData.user?.id || staff.user_id,
        staff_name: staff.full_name,
        staff_email: staff.email,
        staff_role: staff.role,
        action: "Staff Login",
        action_category: "authentication",
        details: {
          login_method: "unified_staff_login",
          role: staff.role,
          cooperative_id: organization.cooperative_id || organization.slug,
        },
      })
    } catch (logError) {
      console.log("[v0] Activity log error (non-fatal):", logError)
    }

    console.log("[v0] Login successful for:", staff.email, "Role:", staff.role)

    const rolePathMap: Record<string, string> = {
      admin: "admin",
      cooperative_admin: "admin",
      loan_officer: "loan",
      auditor: "audit",
      accountant: "account",
    }

    const rolePath = rolePathMap[staff.role] || "admin"

    return NextResponse.json({
      success: true,
      role: staff.role,
      slug: organization.slug,
      redirectUrl: `/${organization.slug}/${rolePath}/dashboard`,
      staff: {
        id: staff.id,
        name: staff.full_name,
        email: staff.email,
        role: staff.role,
      },
    })
  } catch (error: any) {
    console.error("[v0] Unified login error:", error)
    return NextResponse.json({ error: "Internal server error. Please try again." }, { status: 500 })
  }
}
