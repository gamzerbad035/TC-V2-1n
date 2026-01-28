import { type NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"
import { getMemberSession } from "@/lib/member-auth"

export async function POST(request: NextRequest) {
  try {
    const session = await getMemberSession()

    if (!session) {
      console.log("[v0] No session found for profile completion")
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const data = await request.json()
    console.log("[v0] Profile completion data received:", { ...data, monthlyIncome: data.monthlyIncome ? "***" : null })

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

    console.log("[v0] Updating member profile for ID:", session.memberId)

    const { data: updatedMember, error } = await supabase
      .from("members")
      .update(updateData)
      .eq("id", session.memberId)
      .select()
      .single()

    if (error) {
      console.error("[v0] Database error updating profile:", error)
      return NextResponse.json({ error: "Failed to update profile" }, { status: 500 })
    }

    console.log("[v0] Profile updated successfully")
    return NextResponse.json({ success: true, member: updatedMember })
  } catch (error: any) {
    console.error("[v0] Profile completion error:", error)
    return NextResponse.json({ error: error.message || "An error occurred" }, { status: 500 })
  }
}
