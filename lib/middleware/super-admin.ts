import { NextRequest, NextResponse } from "next/server"
import { getSuperAdminSession } from "@/lib/super-admin-auth"

export async function requireSuperAdmin(request: NextRequest): Promise<NextResponse | null> {
  const session = await getSuperAdminSession()

  if (!session) {
    console.log("[v0] Unauthorized administrative access attempt")
    return NextResponse.json({ error: "Unauthorized. Please login." }, { status: 401 })
  }

  // Optionally check specific permissions here
  // if (!hasSuperAdminPermission(session.permissions, 'required_permission')) {
  //   return NextResponse.json({ error: "Insufficient permissions" }, { status: 403 })
  // }

  // Session is valid, allow request to proceed
  return null
}
