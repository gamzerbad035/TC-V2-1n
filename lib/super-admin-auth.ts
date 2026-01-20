import { SignJWT, jwtVerify } from "jose"
import { cookies } from "next/headers"

const JWT_SECRET = new TextEncoder().encode(
  process.env.JWT_SECRET || process.env.SUPABASE_JWT_SECRET || "super-admin-secret-key-min-32-chars-long!",
)

export interface SuperAdminSession {
  superAdminId: string
  userId: string
  email: string
  fullName: string
  role: string
  expiresAt: number
}

export async function createSuperAdminSession(data: Omit<SuperAdminSession, "expiresAt">): Promise<string> {
  const expiresAt = Date.now() + 8 * 60 * 60 * 1000 // 8 hours (shorter than staff/members for security)

  const token = await new SignJWT({ ...data, expiresAt })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("8h")
    .sign(JWT_SECRET)

  const cookieStore = await cookies()
  cookieStore.set("super_admin_session", token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict", // Stricter than staff/members for security
    maxAge: 8 * 60 * 60, // 8 hours
    path: "/",
  })

  console.log("[v0] Super admin session created for:", data.email)
  return token
}

export async function getSuperAdminSession(): Promise<SuperAdminSession | null> {
  try {
    const cookieStore = await cookies()
    const token = cookieStore.get("super_admin_session")?.value

    if (!token) {
      console.log("[v0] No super_admin_session cookie found")
      return null
    }

    const { payload } = await jwtVerify(token, JWT_SECRET)
    const session = payload as unknown as SuperAdminSession

    if (session.expiresAt < Date.now()) {
      console.log("[v0] Super admin session expired")
      await clearSuperAdminSession()
      return null
    }

    console.log("[v0] Super admin session valid:", session.email, "Role:", session.role)
    return session
  } catch (error) {
    console.error("[v0] Error getting super admin session:", error)
    return null
  }
}

export async function clearSuperAdminSession(): Promise<void> {
  const cookieStore = await cookies()
  cookieStore.delete("super_admin_session")
  console.log("[v0] Super admin session cleared")
}

export function isSuperAdminRole(role: string): boolean {
  return role === "super_admin"
}

export function hasSuperAdminPermission(
  permissions: Record<string, boolean> | undefined,
  requiredPermission: string,
): boolean {
  if (!permissions) return false
  return permissions[requiredPermission] === true
}
