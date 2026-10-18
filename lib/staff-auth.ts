import { createAdminClient } from "@/lib/supabase/server"
import { sessionSecret, SESSION_ISSUER } from "@/lib/session-secret"
import { SignJWT, jwtVerify } from "jose"
import { cookies } from "next/headers"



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
    .setIssuer(SESSION_ISSUER).setAudience("staff").sign(sessionSecret("staff"))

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

    if (!token) return null

    const { payload } = await jwtVerify(token, sessionSecret("staff"), { issuer: SESSION_ISSUER, audience: "staff", algorithms: ["HS256"] })
    const session = payload as unknown as StaffSession

    if (session.expiresAt < Date.now()) {
      await clearStaffSession()
      return null
    }

    const { data: staff, error } = await createAdminClient().from("cooperative_users")
      .select("status, organization_id, role, organizations(status)").eq("id", session.staffDbId).maybeSingle()
    const org = staff?.organizations as unknown as { status: string } | null
    if (error || !staff || staff.status !== "active" || staff.role !== session.role || staff.organization_id !== session.organizationId || !org || !["active", "approved"].includes(org.status)) return null
    return session
  } catch {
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

