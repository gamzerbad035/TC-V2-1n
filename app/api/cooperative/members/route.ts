import { getAdminSession } from "@/lib/admin-auth"
import { randomBytes } from "node:crypto"
import { normalizeEmail } from "@/lib/auth-input"
import { sendMemberAction } from "@/lib/auth-actions"
import { publicMember } from "@/lib/public-member"
import { type NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/admin"
import bcrypt from "bcryptjs"

function generateMemberId(organizationId: string): string {
  const prefix = "MEM"
  const orgPart = organizationId.substring(0, 4).toUpperCase().replace(/[^A-Z0-9]/g, "0")
  const timestamp = Date.now().toString().slice(-6)
  const random = Math.floor(Math.random() * 1000).toString().padStart(3, "0")
  return `${prefix}${orgPart}${timestamp}${random}`.substring(0, 12)
}


// Generate a 10-digit numeric account number

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const session = await getAdminSession()
    const { full_name, phone, address, custom_data } = body
    const email = normalizeEmail(body.email)
    const organization_id = session.organizationId

    if (!organization_id || !full_name || !email) {
      return NextResponse.json(
        { error: "Missing required fields: organization_id, full_name, and email are required" },
        { status: 400 }
      )
    }

    const supabase = createAdminClient()

    // Check if email already exists for this organization
    const { data: existingMember } = await supabase
      .from("members")
      .select("id")
      .eq("organization_id", organization_id)
      .eq("email", email.toLowerCase().trim())
      .maybeSingle()

    if (existingMember) {
      return NextResponse.json(
        { error: "A member with this email already exists in your cooperative" },
        { status: 400 }
      )
    }

    // Generate member ID, temporary password, and virtual account number
    const memberId = generateMemberId(organization_id)
    const tempPassword = randomBytes(32).toString("hex")
    const passwordHash = await bcrypt.hash(tempPassword, 10)

    // Parse full name into first and last names
    const nameParts = full_name.trim().split(" ")
    const firstName = nameParts[0] || ""
    const lastName = nameParts.slice(1).join(" ") || ""


    // Create the member with virtual account number
    const { data: newMember, error: insertError } = await supabase
      .from("members")
      .insert({
        organization_id,
        member_id: memberId,
        full_name: full_name.trim(),
        first_name: firstName,
        last_name: lastName,
        email: email.toLowerCase().trim(),
        phone: phone || null,
        address: address || null,
        password_hash: passwordHash,
        custom_data: custom_data && typeof custom_data === "object" && !Array.isArray(custom_data) ? custom_data : {},
        password_changed: true,
        email_verified: false,
        status: "active", // Manually added members are active immediately
        join_date: new Date().toISOString(),
      })
      .select()
      .single()

    if (insertError) {
      console.error("Error creating member:", insertError)
      return NextResponse.json({ error: insertError.message || "Failed to add member" }, { status: 500 })
    }

    // Create member wallet
    await supabase.from("member_wallets").insert({
      member_id: newMember.id,
      organization_id,
      balance: 0,
      total_deposits: 0,
      total_withdrawals: 0,
    })

    let invitationEmailSent = false
    try { await sendMemberAction(newMember, "reset"); invitationEmailSent = true } catch { console.error("Member invitation email could not be delivered") }
    // Log the activity
    try {
      await supabase.from("staff_activity_logs").insert({
        organization_id,
        staff_name: "Cooperative Admin",
        staff_role: "admin",
        action: "member_added_manually",
        action_category: "members",
        target_type: "member",
        target_id: newMember.id,
        target_name: full_name,
        details: {
          member_id: memberId,
          email: email,
          added_at: new Date().toISOString(),
        },
      })
    } catch (logError) {
      console.error("Activity log error (non-critical):", logError)
    }

    return NextResponse.json({
      success: true,
      member: {
        id: newMember.id,
        member_id: memberId,
        email: email,
        invitationEmailSent,
      },
      message: "Member added successfully",
    })
  } catch (error) {
    console.error("Add member error:", error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to add member" },
      { status: 500 }
    )
  }
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const session = await getAdminSession()
    const organizationId = session.organizationId

    if (!organizationId) {
      return NextResponse.json({ error: "Organization ID required" }, { status: 400 })
    }

    const supabase = createAdminClient()

    const { data: members, error } = await supabase
      .from("members")
      .select("*")
      .eq("organization_id", organizationId)
      .order("created_at", { ascending: false })

    if (error) {
      console.error("Error fetching members:", error)
      return NextResponse.json({ error: "Failed to fetch members" }, { status: 500 })
    }

    return NextResponse.json({ members: members.map(publicMember) })
  } catch (error) {
    console.error("Get members error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}

