import { cookies } from "next/headers"
import { createClient } from "@/lib/supabase/server"

const MEMBER_SESSION_COOKIE = "member_session"

interface MemberSession {
  memberId: string
  memberDbId: string
  organizationId: string
  email: string
  fullName: string
  expiresAt: number
}

export async function createMemberSession(data: Omit<MemberSession, "expiresAt">) {
  const expiresAt = Date.now() + 7 * 24 * 60 * 60 * 1000 // 7 days
  const session: MemberSession = { ...data, expiresAt }

  const cookieStore = await cookies()
  cookieStore.set(MEMBER_SESSION_COOKIE, JSON.stringify(session), {
    httpOnly: false,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    expires: new Date(expiresAt),
    path: "/",
  })

  return session
}

export async function getMemberSession(): Promise<MemberSession | null> {
  const cookieStore = await cookies()
  const sessionCookie = cookieStore.get(MEMBER_SESSION_COOKIE)

  if (!sessionCookie?.value) {
    return null
  }

  try {
    const session: MemberSession = JSON.parse(sessionCookie.value)

    // Check if session has expired
    if (session.expiresAt < Date.now()) {
      await clearMemberSession()
      return null
    }

    return session
  } catch {
    return null
  }
}

export async function clearMemberSession() {
  const cookieStore = await cookies()
  cookieStore.delete(MEMBER_SESSION_COOKIE)
}

export async function getMemberFromSession() {
  const session = await getMemberSession()

  if (!session) {
    return null
  }

  const supabase = await createClient()

  const { data: member } = await supabase
    .from("members")
    .select("*, organizations(*)")
    .eq("id", session.memberDbId)
    .single()

  return member
}
