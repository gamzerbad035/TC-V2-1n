import { type NextRequest, NextResponse } from "next/server"
import { createClient, createAdminClient } from "@/lib/supabase/server"
import bcrypt from "bcryptjs"

// Generate a unique member ID
async function generateUniqueMemberId(supabase: ReturnType<typeof createAdminClient>): Promise<string> {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789" // Removed confusing chars: I, O, 0, 1
  let attempts = 0
  const maxAttempts = 10

  while (attempts < maxAttempts) {
    let memberId = "MEM"
    for (let i = 0; i < 6; i++) {
      memberId += chars.charAt(Math.floor(Math.random() * chars.length))
    }

    // Check if this member ID already exists
    const { data: existing } = await supabase
      .from("members")
      .select("id")
      .eq("member_id", memberId)
      .maybeSingle()

    if (!existing) {
      return memberId
    }
    attempts++
  }

  // Fallback: use timestamp-based ID
  const timestamp = Date.now().toString(36).toUpperCase()
  return `MEM${timestamp}`.slice(0, 9)
}

// Generate a 10-digit numeric account number
function generateAccountNumber(organizationId: string): string {
  const orgHash = organizationId
    .replace(/-/g, "")
    .split("")
    .map((c) => c.charCodeAt(0) % 10)
    .slice(0, 4)
    .join("")
  const timestamp = Date.now().toString().slice(-6)
  return (orgHash + timestamp).padStart(10, "0").slice(0, 10)
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    const adminClient = createAdminClient()

    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Get organization admin
    const { data: orgAdmin } = await adminClient
      .from("organization_admins")
      .select("organization_id")
      .eq("user_id", user.id)
      .maybeSingle()

    if (!orgAdmin?.organization_id) {
      return NextResponse.json({ error: "Not authorized" }, { status: 403 })
    }

    const { organizationId, firstName, lastName, email, phone, address, password, customFields } =
      await request.json()

    if (!organizationId || !firstName || !lastName || !email || !phone || !password) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 })
    }

    if (organizationId !== orgAdmin.organization_id) {
      return NextResponse.json({ error: "Unauthorized: Organization mismatch" }, { status: 403 })
    }

    // Verify organization exists and is active
    const { data: org } = await adminClient
      .from("organizations")
      .select("id, name, cooperative_id, status")
      .eq("id", organizationId)
      .maybeSingle()

    if (!org) {
      return NextResponse.json({ error: "Organization not found" }, { status: 404 })
    }

    if (org.status !== "active" && org.status !== "approved") {
      return NextResponse.json({ error: "Organization is not active" }, { status: 400 })
    }

    // Check if email already exists in this organization
    const { data: existingMember } = await adminClient
      .from("members")
      .select("id")
      .eq("organization_id", organizationId)
      .eq("email", email.toLowerCase())
      .maybeSingle()

    if (existingMember) {
      return NextResponse.json({ error: "This email is already registered" }, { status: 400 })
    }

    // Hash password
    const passwordHash = await bcrypt.hash(password, 12)

    // Generate unique member ID
    const memberId = await generateUniqueMemberId(supabase)
    const accountNumber = generateAccountNumber(organizationId)

    // Create member
    const { data: member, error: memberError } = await supabase
      .from("members")
      .insert({
        organization_id: organizationId,
        member_id: memberId,
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        full_name: `${firstName.trim()} ${lastName.trim()}`,
        email: email.toLowerCase().trim(),
        phone: phone.trim(),
        address: address?.trim() || null,
        password_hash: passwordHash,
        password_changed: false,
        status: "active",
        join_date: new Date().toISOString(),
        virtual_account_number: accountNumber,
        virtual_account_bank: "TrustCoop Bank",
        virtual_account_name: `${firstName.trim()} ${lastName.trim()}`,
      })
      .select()
      .single()

    if (memberError) {
      console.error("Member creation error:", memberError)
      return NextResponse.json({ error: "Failed to create member" }, { status: 500 })
    }

    // Create wallet for member
    await supabase.from("member_wallets").insert({
      member_id: member.id,
      organization_id: organizationId,
      balance: 0,
      total_deposits: 0,
      total_withdrawals: 0,
    })

    return NextResponse.json({
      success: true,
      memberId: member.member_id,
      message: "Member created successfully",
    })
  } catch (error) {
    console.error("Error creating member:", error)
    return NextResponse.json({ error: "An error occurred during member creation" }, { status: 500 })
  }
}
