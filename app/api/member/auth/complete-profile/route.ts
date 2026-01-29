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
      date_of_birth: data.dateOfBirth || null,
      address: data.address || null,
      occupation: data.occupation || null,
      employer: data.employer || null,
      monthly_income: data.monthlyIncome ? Number.parseFloat(data.monthlyIncome) : null,
      next_of_kin_name: data.nextOfKinName || null,
      next_of_kin_phone: data.nextOfKinPhone || null,
      next_of_kin_relationship: data.nextOfKinRelationship || null,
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

    return NextResponse.json({ success: true, member: updatedMember })
  } catch (error: any) {
    console.error("Profile completion error:", error)
    return NextResponse.json({ error: error.message || "An error occurred" }, { status: 500 })
  }
}
