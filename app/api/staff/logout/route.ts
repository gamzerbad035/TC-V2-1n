import { createClient } from "@/lib/supabase/server"
import { NextResponse } from "next/server"
import { clearStaffSession } from "@/lib/staff-auth"

export async function POST() {
  try {
    await clearStaffSession()
    await (await createClient()).auth.signOut()
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("[v0] Staff logout error:", error)
    return NextResponse.json({ error: "Logout failed" }, { status: 500 })
  }
}

