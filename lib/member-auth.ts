import { cookies } from "next/headers"
import { SignJWT, jwtVerify } from "jose"

const SECRET_KEY = new TextEncoder().encode(
  process.env.JWT_SECRET || "trustcoop-member-secret-key-change-in-production",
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
  console.log("[v0] Creating member session with data:", {
    memberId: sessionData.memberId,
    email: sessionData.email,
    organizationId: sessionData.organizationId,
  })

  const expiresAt = Date.now() + SESSION_DURATION
  const session: MemberSession = { ...sessionData, expiresAt }

  const token = await new SignJWT(session).setProtectedHeader({ alg: "HS256" }).setExpirationTime("7d").sign(SECRET_KEY)

  console.log("[v0] JWT token created, setting cookie")

  const cookieStore = await cookies()
  cookieStore.set("member_session", token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: SESSION_DURATION / 1000,
    path: "/",
  })

  console.log("[v0] Member session cookie set successfully")

  return session
}

export async function getMemberSession(): Promise<MemberSession | null> {
  try {
    const cookieStore = await cookies()
    const token = cookieStore.get("member_session")?.value

    console.log("[v0] getMemberSession called, token exists:", !!token)

    if (!token) {
      console.log("[v0] No member_session cookie found")
      return null
    }

    const { payload } = await jwtVerify(token, SECRET_KEY)
    const session = payload as unknown as MemberSession

    console.log("[v0] Session validated for member:", {
      memberId: session.memberId,
      email: session.email,
      expiresAt: new Date(session.expiresAt).toISOString(),
    })

    // Check expiration
    if (session.expiresAt < Date.now()) {
      console.log("[v0] Session expired, destroying")
      await destroyMemberSession()
      return null
    }

    console.log("[v0] Session valid, returning session data")
    return session
  } catch (error) {
    console.error("[v0] Session validation error:", error)
    return null
  }
}

export async function destroyMemberSession() {
  console.log("[v0] Destroying member session")
  const cookieStore = await cookies()
  cookieStore.delete("member_session")
}
