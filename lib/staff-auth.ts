import { SignJWT, jwtVerify } from "jose"
import { cookies } from "next/headers"

const JWT_SECRET = new TextEncoder().encode(
  process.env.JWT_SECRET || process.env.SUPABASE_JWT_SECRET || "your-secret-key-min-32-chars-long!",
)

export interface StaffSession {
  staffDbId: string
  staffUserId: string | null
  email: string
  fullName: string // This is the name property in the session
  role: string
  organizationId: string
  organizationSlug: string
  organizationName: string
  expiresAt: number
}

export async function createStaffSession(data: Omit<StaffSession, "expiresAt">): Promise<string> {
  const expiresAt = Date.now() + 7 * 24 * 60 * 60 * 1000 // 7 days

  const token = await new SignJWT({ ...data, expiresAt })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(JWT_SECRET)

  const cookieStore = await cookies()
  cookieStore.set("staff_session", token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 7 * 24 * 60 * 60,
    path: "/",
  })

  return token
}

export async function getStaffSession(): Promise<StaffSession | null> {
  try {
    const cookieStore = await cookies()
    const token = cookieStore.get("staff_session")?.value

    if (!token) {
      console.log("[v0] No staff_session cookie found")
      return null
    }

    const { payload } = await jwtVerify(token, JWT_SECRET)
    const session = payload as unknown as StaffSession

    if (session.expiresAt < Date.now()) {
      console.log("[v0] Staff session expired")
      await clearStaffSession()
      return null
    }

    console.log("[v0] Staff session valid:", session.email, "Role:", session.role)
    return session
  } catch (error) {
    console.error("[v0] Error getting staff session:", error)
    return null
  }
}

export async function clearStaffSession(): Promise<void> {
  const cookieStore = await cookies()
  cookieStore.delete("staff_session")
}

export function hasPermission(role: string, requiredRoles: string[]): boolean {
  // Admin has full access
  if (role === "admin") return true
  return requiredRoles.includes(role)
}
