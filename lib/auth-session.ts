import { readAuthCookie, writeAuthCookie, clearAuthCookie } from "@/lib/auth-cookie-options";
import { cookies } from "next/headers"
import { createClient } from "@/lib/supabase/server"
import type { UserSession } from "./types"

const USER_SESSION_COOKIE = "user_session"

export async function createUserSession(data: Omit<UserSession, "expiresAt">): Promise<UserSession> {
  const expiresAt = Date.now() + 12 * 60 * 60 * 1000 // 12 hours (legacy session)
  const session: UserSession = { ...data, expiresAt }

  const cookieStore = await cookies()
  await writeAuthCookie(cookieStore, USER_SESSION_COOKIE, JSON.stringify(session), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    expires: new Date(expiresAt),
    path: "/",
  })

  return session
}

export async function getUserSession(): Promise<UserSession | null> {
  const cookieStore = await cookies()
  const sessionCookie = (await readAuthCookie(cookieStore, USER_SESSION_COOKIE))

  if (!sessionCookie?.value) {
    return null
  }

  try {
    const session: UserSession = JSON.parse(sessionCookie.value)

    // Check if session has expired
    if (session.expiresAt < Date.now()) {
      await clearUserSession()
      return null
    }

    return session
  } catch {
    return null
  }
}

export async function clearUserSession() {
  const cookieStore = await cookies()
  await clearAuthCookie(cookieStore, USER_SESSION_COOKIE)
}

export async function getUserFromSession() {
  const session = await getUserSession()
  if (!session) return null

  const supabase = await createClient()

  // Fetch user based on role
  if (session.role === "trustcoop_admin" || session.role === "trustcoop_staff") {
    const { data } = await supabase.from("trustcoop_admins").select("*").eq("id", session.userDbId).single()
    return data
  }

  if (
    session.role === "cooperative_admin" ||
    session.role === "cooperative_staff" ||
    session.role === "loan_officer" ||
    session.role === "auditor"
  ) {
    const { data } = await supabase
      .from("cooperative_users")
      .select("*, organizations(*)")
      .eq("id", session.userDbId)
      .single()
    return data
  }

  if (session.role === "member") {
    const { data } = await supabase.from("members").select("*, organizations(*)").eq("id", session.userDbId).single()
    return data
  }

  return null
}

// Helper to determine dashboard URL based on user type
export async function getDashboardUrlForUser(userId: string): Promise<string | null> {
  const supabase = await createClient()

  // Check if CoovantaOS Admin
  const { data: trustcoopAdmin } = await supabase.from("trustcoop_admins").select("role").eq("user_id", userId).single()

  if (trustcoopAdmin) {
    if (trustcoopAdmin.role === "manager") {
      return "/trustcoop/admin/dashboard"
    }
    return "/trustcoop/staff/dashboard"
  }

  // Check if Cooperative User
  const { data: coopUser } = await supabase
    .from("cooperative_users")
    .select("role, organizations(slug)")
    .eq("user_id", userId)
    .single()

  if (coopUser && coopUser.organizations) {
    const slug = (coopUser.organizations as any).slug
    if (coopUser.role === "admin") {
      return `/${slug}/admin/dashboard`
    }
    if (coopUser.role === "loan_officer") {
      return `/${slug}/loan/dashboard`
    }
    if (coopUser.role === "auditor") {
      return `/${slug}/audit/dashboard`
    }
    return `/${slug}/staff/dashboard`
  }

  // Check if Organization Admin (legacy)
  const { data: orgAdmin } = await supabase
    .from("organization_admins")
    .select("organizations(slug)")
    .eq("user_id", userId)
    .single()

  if (orgAdmin && orgAdmin.organizations) {
    const slug = (orgAdmin.organizations as any).slug
    return `/${slug}/admin/dashboard`
  }

  // Check if Member
  const { data: member } = await supabase.from("members").select("organizations(slug)").eq("user_id", userId).single()

  if (member && member.organizations) {
    const slug = (member.organizations as any).slug
    return `/${slug}/member/dashboard`
  }

  return null
}
