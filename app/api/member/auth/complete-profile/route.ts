import { publicMember } from "@/lib/public-member"
import { type NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"
import { getMemberSession } from "@/lib/member-auth"

export async function POST(request: NextRequest) {
  try {
    const session = await getMemberSession()

    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const data = await request.json()
    const supabase = await createAdminClient()

    // Build update object with all provided fields
    const updateData: any = {
      first_name: data.first_name || null,
      last_name: data.last_name || null,
      phone: data.phone || null,
      phone_verified: false,
      phone_verified_at: null,
      date_of_birth: data.date_of_birth || null,
      address: data.address || null,
      occupation: data.occupation || null,
      employer: data.employer || null,
      monthly_income: data.monthly_income ? Number.parseFloat(data.monthly_income) : null,
      bank_code: data.bank_code || null,
      bank_name: data.bank_name || null,
      bank_account_number: data.bank_account_number || null,
      bank_account_name: data.bank_account_name || null,
      next_of_kin_name: data.next_of_kin_name || null,
      next_of_kin_phone: data.next_of_kin_phone || null,
      next_of_kin_relationship: data.next_of_kin_relationship || null,
    }

    // Ensure full_name is set
    if (data.first_name || data.last_name) {
      updateData.full_name = `${data.first_name || ""} ${data.last_name || ""}`.trim()
    }

    // Add profile picture URL if provided
    if (data.profilePictureUrl) {
      updateData.profile_picture_url = data.profilePictureUrl
    }

    const { data: updatedMember, error } = await supabase
      .from("members")
      .update(updateData)
      .eq("id", session.memberId)
      .select()
      .single()

    if (error) {
      console.error("Database error updating profile:", error)
      return NextResponse.json({ error: "Failed to update profile" }, { status: 500 })
    }

    return NextResponse.json({ success: true, member: publicMember(updatedMember) })
  } catch (error: any) {
    console.error("Profile completion error:", error)
    return NextResponse.json({ error: error.message || "An error occurred" }, { status: 500 })
  }
}

