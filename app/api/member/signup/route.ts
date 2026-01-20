import { type NextRequest, NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import bcrypt from "bcryptjs"

export async function POST(request: NextRequest) {
  try {
    const { email, password, cooperativeSlug } = await request.json()

    const supabase = await createClient()

    // Get cooperative
    const { data: cooperative, error: coopError } = await supabase
      .from("organizations")
      .select("id, name, cooperative_id")
      .eq("slug", cooperativeSlug)
      .eq("status", "active")
      .single()

    if (coopError || !cooperative) {
      return NextResponse.json({ error: "Invalid cooperative" }, { status: 400 })
    }

    // Check if member already exists with this email
    const { data: existingMember } = await supabase
      .from("members")
      .select("id")
      .eq("organization_id", cooperative.id)
      .eq("email", email)
      .maybeSingle()

    if (existingMember) {
      return NextResponse.json({ error: "Email already registered" }, { status: 400 })
    }

    // Hash password
    const passwordHash = await bcrypt.hash(password, 10)

    // Generate member ID
    const memberCount = await supabase
      .from("members")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", cooperative.id)

    const memberId = `${cooperative.cooperative_id}-M${String((memberCount.count || 0) + 1).padStart(4, "0")}`

    // Create member
    const { error: insertError } = await supabase.from("members").insert({
      organization_id: cooperative.id,
      member_id: memberId,
      email,
      password_hash: passwordHash,
      full_name: "",
      status: "pending",
      email_verified: false,
    })

    if (insertError) {
      return NextResponse.json({ error: "Failed to create account" }, { status: 500 })
    }

    return NextResponse.json({ success: true, memberId })
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
