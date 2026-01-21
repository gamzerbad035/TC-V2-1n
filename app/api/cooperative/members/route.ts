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

function generateTempPassword(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789"
  let password = ""
  for (let i = 0; i < 10; i++) {
    password += chars.charAt(Math.floor(Math.random() * chars.length))
  }
  return password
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
    const body = await request.json()
    const { organization_id, full_name, email, phone, address, custom_data } = body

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
    const tempPassword = generateTempPassword()
    const passwordHash = await bcrypt.hash(tempPassword, 10)
    const accountNumber = generateAccountNumber(organization_id)

    // Parse full name into first and last names
    const nameParts = full_name.trim().split(" ")
    const firstName = nameParts[0] || ""
    const lastName = nameParts.slice(1).join(" ") || ""

    console.log("[v0] Creating member with account number:", accountNumber)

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
        password_changed: false,
        status: "active", // Manually added members are active immediately
        join_date: new Date().toISOString(),
        date_joined: new Date().toISOString(),
        custom_data: custom_data || {},
        virtual_account_number: accountNumber,
        virtual_account_bank: "TrustCoop Bank",
        virtual_account_name: full_name.trim(),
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
        tempPassword: tempPassword, // Return temp password so admin can share with member
        accountNumber: accountNumber, // Return account number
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
    const organizationId = searchParams.get("organizationId")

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

    return NextResponse.json({ members })
  } catch (error) {
    console.error("Get members error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
