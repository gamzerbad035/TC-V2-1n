import { type NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"
import { getMemberSession } from "@/lib/member-session"

export async function POST(request: NextRequest) {
  try {
    const session = await getMemberSession()

    if (!session) {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 })
    }

    const { fullName, phone, address, profilePictureUrl } = await request.json()

    const supabase = createAdminClient()

    // Update member profile
    const updateData: any = {
      full_name: fullName,
      phone,
      address,
    }

    if (profilePictureUrl) {
      updateData.profile_picture_url = profilePictureUrl
    }

    const { error: updateError } = await supabase.from("members").update(updateData).eq("id", session.memberDbId)

    if (updateError) {
      return NextResponse.json({ error: "Failed to update profile" }, { status: 500 })
    }

    return NextResponse.json({ success: true })
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
