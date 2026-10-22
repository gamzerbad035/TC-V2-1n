import { staffSeatUsage } from "@/lib/staff-seats";
import { isTemporaryAuthError } from "@/lib/platform-access";
import { staffSubscriptionActive, isStaffRole } from "@/lib/staff-permissions";
import { cooperativeMfaSatisfied } from "@/lib/cooperative-access";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { sessionSecret, SESSION_ISSUER } from "@/lib/session-secret";
import { SignJWT, jwtVerify, decodeJwt } from "jose";
import { cookies } from "next/headers";

export interface StaffSession {
  staffDbId: string;
  staffUserId: string | null;
  email: string;
  fullName: string; // This is the name property in the session
  role: string;
  organizationId: string;
  organizationSlug: string;
  organizationName: string;
  nativeSessionId?: string;
  accessVersion?: string;
  expiresAt: number;
}

export async function createStaffSession(
  data: Omit<StaffSession, "expiresAt">,
): Promise<string> {
  const expiresAt = Date.now() + 8 * 60 * 60 * 1000; // Eight-hour staff session

  const token = await new SignJWT({ ...data, expiresAt })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("8h")
    .setIssuer(SESSION_ISSUER)
    .setAudience("staff")
    .sign(sessionSecret("staff"));

  const cookieStore = await cookies();
  cookieStore.set("staff_session", token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 8 * 60 * 60,
    path: "/",
  });

  return token;
}

export async function getStaffSession(): Promise<StaffSession | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get("staff_session")?.value;

    if (!token) return null;

    const { payload } = await jwtVerify(token, sessionSecret("staff"), {
      issuer: SESSION_ISSUER,
      audience: "staff",
      algorithms: ["HS256"],
    });
    const session = payload as unknown as StaffSession;

    if (session.expiresAt < Date.now()) {
      await clearStaffSession();
      return null;
    }

    if (
      !session.nativeSessionId ||
      !session.staffUserId ||
      !isStaffRole(session.role)
    )
      return null;
    const native = await createClient();
    const {
      data: { user },
      error: userError,
    } = await native.auth.getUser();
    if (isTemporaryAuthError(userError))
      throw Error("Staff access is temporarily unavailable.");
    const {
      data: { session: nativeSession },
    } = await native.auth.getSession();
    if (
      userError ||
      !user?.email_confirmed_at ||
      user.id !== session.staffUserId ||
      !nativeSession ||
      decodeJwt(nativeSession.access_token).session_id !==
        session.nativeSessionId ||
      !(await cooperativeMfaSatisfied(native, user))
    )
      return null;
    const db = createAdminClient();
    const { data: staff, error } = await db
      .from("cooperative_users")
      .select(
        "id,user_id,email,full_name,status,organization_id,role,permissions,is_primary_admin",
      )
      .eq("id", session.staffDbId)
      .eq("organization_id", session.organizationId)
      .maybeSingle();
    const { data: org, error: orgError } = await db
      .from("organizations")
      .select(
        "id,name,slug,status,subscription_plan,subscription_status,subscription_end_date",
      )
      .eq("id", session.organizationId)
      .maybeSingle();
    if (error || orgError)
      throw Error("Staff access is temporarily unavailable.");
    if (
      !staff ||
      staff.status !== "active" ||
      staff.permissions?.retired ||
      staff.is_primary_admin ||
      staff.user_id !== user.id ||
      staff.role !== session.role ||
      (staff.permissions?.session_version || "") !==
        (session.accessVersion || "") ||
      !org ||
      !staffSubscriptionActive(org)
    )
      return null;
    const allocation = await staffSeatUsage(
      session.organizationId,
      org.subscription_plan,
    );
    if (!allocation.allowedIds.includes(staff.id)) return null;
    session.fullName = staff.full_name;
    session.email = staff.email;
    session.organizationName = org.name;
    session.organizationSlug = org.slug;
    return session;
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === "Staff access is temporarily unavailable."
    )
      throw error;
    return null;
  }
}

export async function clearStaffSession(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete("staff_session");
}

export function hasPermission(role: string, requiredRoles: string[]): boolean {
  // Admin has full access
  if (role === "admin") return true;
  return requiredRoles.includes(role);
}
