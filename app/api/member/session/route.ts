import { NextResponse } from "next/server"
import { getMemberSession } from "@/lib/member-auth"

export async function GET() {
  try {
    const session = await getMemberSession()

    if (!session) {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 })
    }

    return NextResponse.json({ session })
  } catch (error) {
    console.error("Session error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
