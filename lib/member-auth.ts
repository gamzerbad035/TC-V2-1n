import { cookies } from "next/headers"
import { SignJWT, jwtVerify } from "jose"

const SECRET_KEY = new TextEncoder().encode(
  process.env.SUPABASE_JWT_SECRET || process.env.JWT_SECRET || "trustcoop-member-secret-key-change-in-production",
)
const SESSION_DURATION = 7 * 24 * 60 * 60 * 1000 // 7 days

export interface MemberSession {
  memberId: string // Database ID (UUID)
  memberPublicId: string // member_id field (e.g., "MEM001")
  organizationId: string
  organizationName: string
  cooperativeId: string
  email: string
  fullName: string
  status: string
  expiresAt: number
}

export async function createMemberSession(sessionData: Omit<MemberSession, "expiresAt">) {
  const expiresAt = Date.now() + SESSION_DURATION
  const session: MemberSession = { ...sessionData, expiresAt }

  const token = await new SignJWT(session).setProtectedHeader({ alg: "HS256" }).setExpirationTime("7d").sign(SECRET_KEY)

  const cookieStore = await cookies()
  cookieStore.set("member_session", token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: SESSION_DURATION / 1000,
    path: "/",
  })

  return session
}

export async function getMemberSession(): Promise<MemberSession | null> {
  try {
    const cookieStore = await cookies()
    const token = cookieStore.get("member_session")?.value

    if (!token) {
      return null
    }

    const { payload } = await jwtVerify(token, SECRET_KEY)
    const session = payload as unknown as MemberSession

    // Check expiration
    if (session.expiresAt < Date.now()) {
      await destroyMemberSession()
      return null
    }

    return session
  } catch (error) {
    console.error("Session validation error:", error)
    return null
  }
}

export async function destroyMemberSession() {
  const cookieStore = await cookies()
  cookieStore.delete("member_session")
}
