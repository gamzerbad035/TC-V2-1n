import { currentHost, platformHostAllowed } from "@/lib/tenant-host";
import { readAuthCookie, writeAuthCookie, clearAuthCookie } from "@/lib/auth-cookie-options";
import { SESSION_SECONDS, SESSION_MS, sessionWithinLimit } from "@/lib/session-lifetime";
import { createClient, createAdminClient } from "@/lib/supabase/server"
import { sessionSecret, SESSION_ISSUER } from "@/lib/session-secret"
import { SignJWT, jwtVerify } from "jose"
import { cookies } from "next/headers"



export interface SuperAdminSession {
  superAdminId: string
  userId: string
  email: string
  fullName: string
  role: string
  expiresAt: number
}

export async function createSuperAdminSession(data: Omit<SuperAdminSession, "expiresAt">): Promise<string> {
  const expiresAt = Date.now() + SESSION_MS

  const token = await new SignJWT({ ...data, expiresAt })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("12h")
    .setIssuer(SESSION_ISSUER).setAudience("super-admin").sign(sessionSecret("super-admin"))

  const cookieStore = await cookies()
  await writeAuthCookie(cookieStore, "super_admin_session", token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    maxAge: SESSION_SECONDS,
    path: "/",
  })

  return token
}

export async function getSuperAdminSession(): Promise<SuperAdminSession | null> {
  try {
    if (!platformHostAllowed(await currentHost())) return null;
    const cookieStore = await cookies()
    const token = (await readAuthCookie(cookieStore, "super_admin_session"))?.value

    if (!token) return null

    const { payload } = await jwtVerify(token, sessionSecret("super-admin"), { issuer: SESSION_ISSUER, audience: "super-admin", algorithms: ["HS256"] })
    const session = payload as unknown as SuperAdminSession

    if (!sessionWithinLimit(payload)) {
      await clearSuperAdminSession()
      return null
    }

    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user || user.id !== session.userId) return null
    const { data: owner } = await createAdminClient().from("super_admins").select("id").eq("id", session.superAdminId).eq("user_id", user.id).eq("status", "active").maybeSingle()
    if (!owner) return null
    { // Platform administrators must complete native MFA.
      const { data: assurance } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
      if (assurance?.currentLevel !== "aal2") return null
    }
    return session
  } catch {
    return null
  }
}

export async function clearSuperAdminSession(): Promise<void> {
  const cookieStore = await cookies()
  await clearAuthCookie(cookieStore, "super_admin_session")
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

