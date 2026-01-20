import { type NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"
import { getMemberSession } from "@/lib/member-auth"

export async function GET() {
  try {
    const session = await getMemberSession()

    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const supabase = createAdminClient()

    const { data: member, error } = await supabase.from("members").select("*").eq("id", session.memberId).single()

    if (error || !member) {
      return NextResponse.json({ error: "Member not found" }, { status: 404 })
    }

    const { data: organization } = await supabase
      .from("organizations")
      .select("*")
      .eq("id", session.organizationId)
      .single()

    return NextResponse.json({ member, organization })
  } catch (error) {
    console.error("Profile GET error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}

export async function PUT(request: NextRequest) {
  try {
    const session = await getMemberSession()

    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const data = await request.json()
    const supabase = createAdminClient()

    // Update allowed fields only
    const allowedFields = [
      "first_name",
      "last_name",
      "phone",
      "date_of_birth",
      "address",
      "occupation",
      "employer",
      "monthly_income",
      "next_of_kin_name",
      "next_of_kin_phone",
      "next_of_kin_relationship",
      "bank_account_number",
      "bank_account_name",
      "bank_code",
    ]

    const updateData: any = {}
    for (const field of allowedFields) {
      if (data[field] !== undefined) {
        updateData[field] = data[field]
      }
    }

    // Update full_name if first or last name changed
    if (data.first_name || data.last_name) {
      const { data: currentMember } = await supabase
        .from("members")
        .select("first_name, last_name")
        .eq("id", session.memberId)
        .single()

      if (currentMember) {
        const firstName = data.first_name || currentMember.first_name
        const lastName = data.last_name || currentMember.last_name
        updateData.full_name = `${firstName} ${lastName}`
      }
    }

    const { error } = await supabase.from("members").update(updateData).eq("id", session.memberId)

    if (error) {
      return NextResponse.json({ error: "Failed to update profile" }, { status: 500 })
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Profile PUT error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
