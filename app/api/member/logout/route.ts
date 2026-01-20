import { NextResponse } from "next/server"
import { destroyMemberSession } from "@/lib/member-auth"

export async function POST() {
  try {
    await destroyMemberSession()
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("[Member Logout] Error:", error)
    return NextResponse.json({ error: "Logout failed" }, { status: 500 })
  }
}
