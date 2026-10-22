import { sendMemberAction } from "@/lib/auth-actions"
import { validPassword } from "@/lib/auth-input"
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

    if (!validPassword(password)) return NextResponse.json({ error: "Use a strong password of 8–72 characters" }, { status: 400 })
    // Hash password
    const passwordHash = await bcrypt.hash(password, 12)

    const memberId = await generateUniqueMemberId(adminClient)
    const { data: member, error: memberError } = await adminClient.from("members").insert({
      organization_id: organizationId, member_id: memberId, first_name: firstName.trim(), last_name: lastName.trim(),
      full_name: `${firstName.trim()} ${lastName.trim()}`, email: email.trim().toLowerCase(), phone: phone.trim(),
      address: address || null, password_hash: passwordHash, password_changed: true, status: "pending", email_verified: false, custom_data: customFields && typeof customFields === "object" ? customFields : {},
    }).select().single()
    if (memberError || !member) return NextResponse.json({ error: "Unable to create member" }, { status: 400 })
    let verificationEmailSent = false
    try { await sendMemberAction(member, "verify"); verificationEmailSent = true } catch { console.error("Member verification email could not be delivered") }

    // Create wallet for member
    await adminClient.from("member_wallets").insert({
      member_id: member.id,
      organization_id: organizationId,
      balance: 0,
      total_deposits: 0,
      total_withdrawals: 0,
    })

    return NextResponse.json({
      success: true,
      verificationEmailSent,
      memberId: member.member_id,
      message: "Member created successfully",
    })
  } catch (error) {
    console.error("Error creating member:", error)
    return NextResponse.json({ error: "An error occurred during member creation" }, { status: 500 })
  }
}

