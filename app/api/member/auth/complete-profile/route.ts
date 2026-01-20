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
    const supabase = createAdminClient()

    const { error } = await supabase
      .from("members")
      .update({
        date_of_birth: data.dateOfBirth || null,
        address: data.address || null,
        occupation: data.occupation || null,
        employer: data.employer || null,
        monthly_income: data.monthlyIncome ? Number.parseFloat(data.monthlyIncome) : null,
        next_of_kin_name: data.nextOfKinName || null,
        next_of_kin_phone: data.nextOfKinPhone || null,
        next_of_kin_relationship: data.nextOfKinRelationship || null,
      })
      .eq("id", session.memberId)

    if (error) {
      return NextResponse.json({ error: "Failed to update profile" }, { status: 500 })
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Profile completion error:", error)
    return NextResponse.json({ error: "An error occurred" }, { status: 500 })
  }
}
