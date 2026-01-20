import { type NextRequest, NextResponse } from "next/server"
import { createClient, createAdminClient } from "@/lib/supabase/server"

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

    const body = await request.json()
    const { organization_id, full_name, email, phone, role, member_id, password } = body

    console.log("[v0] Creating staff:", { organization_id, full_name, email, role, member_id: !!member_id })

    // Verify user is org admin
    const { data: orgAdmin, error: orgAdminError } = await adminClient
      .from("organization_admins")
      .select("*")
      .eq("user_id", user.id)
      .eq("organization_id", organization_id)
      .single()

    if (orgAdminError || !orgAdmin) {
      console.error("[v0] Not an org admin:", { userId: user.id, error: orgAdminError })
      return NextResponse.json({ error: "Unauthorized - not an organization admin" }, { status: 401 })
    }

    // Check if staff with same email already exists
    const { data: existingStaff } = await adminClient
      .from("cooperative_users")
      .select("id")
      .eq("email", email.toLowerCase())
      .eq("organization_id", organization_id)
      .maybeSingle()

    if (existingStaff) {
      return NextResponse.json({ error: "A staff member with this email already exists" }, { status: 400 })
    }

    let userId = null

    // If not linking to existing member, we need to create or find auth user
    if (!member_id) {
      if (!password) {
        return NextResponse.json({ error: "Password is required for new staff accounts" }, { status: 400 })
      }

      if (password.length < 6) {
        return NextResponse.json({ error: "Password must be at least 6 characters" }, { status: 400 })
      }

      // Check if auth user already exists
      const { data: existingUsers } = await adminClient.auth.admin.listUsers()
      const existingAuthUser = existingUsers?.users?.find((u) => u.email?.toLowerCase() === email.toLowerCase())

      if (existingAuthUser) {
        // User exists, use their ID
        userId = existingAuthUser.id
        console.log("[v0] Using existing auth user:", userId)
      } else {
        // Create new auth user
        const { data: authData, error: authError } = await adminClient.auth.admin.createUser({
          email: email.toLowerCase(),
          password,
          email_confirm: true,
        })

        if (authError) {
          console.error("[v0] Auth creation error:", authError)
          return NextResponse.json({ error: authError.message }, { status: 400 })
        }
        userId = authData.user.id
        console.log("[v0] Created new auth user:", userId)
      }
    } else {
      // Linking to existing member - get their user_id if they have one
      const { data: member } = await adminClient.from("members").select("user_id").eq("id", member_id).single()

      if (member?.user_id) {
        userId = member.user_id
      }
    }

    const { data: staff, error: staffError } = await adminClient
      .from("cooperative_users")
      .insert({
        organization_id,
        user_id: userId,
        member_id: member_id || null,
        full_name,
        email: email.toLowerCase(),
        phone,
        role,
        status: "active",
        created_by: user.id,
      })
      .select()
      .single()

    if (staffError) {
      console.error("[v0] Staff creation error:", staffError)
      return NextResponse.json({ error: "Failed to create staff: " + staffError.message }, { status: 400 })
    }

    console.log("[v0] Staff created successfully:", staff.id)

    return NextResponse.json({ staff })
  } catch (error: any) {
    console.error("[v0] Staff API error:", error)
    return NextResponse.json({ error: error.message || "Internal server error" }, { status: 500 })
  }
}
