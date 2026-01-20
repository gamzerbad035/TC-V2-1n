import { cookies } from "next/headers"
import { NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"

export async function GET() {
  try {
    const cookieStore = await cookies()
    const sessionCookie = cookieStore.get("member_session")

    if (!sessionCookie?.value) {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 })
    }

    let session
    try {
      session = JSON.parse(sessionCookie.value)
    } catch {
      return NextResponse.json({ error: "Invalid session" }, { status: 401 })
    }

    if (!session.memberDbId) {
      return NextResponse.json({ error: "Invalid session data" }, { status: 401 })
    }

    const supabase = createAdminClient()

    // Get member with organization using the correct field
    const { data: member, error } = await supabase
      .from("members")
      .select("*, organizations(*)")
      .eq("id", session.memberDbId)
      .single()

    if (error || !member) {
      return NextResponse.json({ error: "Member not found" }, { status: 404 })
    }

    return NextResponse.json({
      member,
      organization: member.organizations,
    })
  } catch (error) {
    console.error("Session error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
