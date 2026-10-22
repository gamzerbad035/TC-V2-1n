import { createAdminClient } from "@/lib/supabase/server";
import { sessionSecret, SESSION_ISSUER } from "@/lib/session-secret";
import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";

const SESSION_DURATION = 7 * 24 * 60 * 60 * 1000; // 7 days

export interface MemberSession {
  memberId: string; // Database ID (UUID)
  memberPublicId: string; // member_id field (e.g., "MEM001")
  organizationId: string;
  organizationName: string;
  cooperativeId: string;
  email: string;
  fullName: string;
  status: string;
  requirePasswordChange?: boolean;
  authVersion?: number;
  expiresAt: number;
}

export async function createMemberSession(
  sessionData: Omit<MemberSession, "expiresAt">,
) {
  const expiresAt = Date.now() + SESSION_DURATION;
  const session: MemberSession = { ...sessionData, expiresAt };

  const token = await new SignJWT({ ...session })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .setIssuer(SESSION_ISSUER)
    .setAudience("member")
    .sign(sessionSecret("member"));

  const cookieStore = await cookies();
  cookieStore.set("member_session", token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: SESSION_DURATION / 1000,
    path: "/",
  });

  return session;
}

class MemberSessionUnavailable extends Error {}

export async function getMemberSession(
  strict = false,
): Promise<MemberSession | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get("member_session")?.value;

    if (!token) {
      return null;
    }

    const { payload } = await jwtVerify(token, sessionSecret("member"), {
      issuer: SESSION_ISSUER,
      audience: "member",
      algorithms: ["HS256"],
    });
    const session = payload as unknown as MemberSession;

    // Check expiration
    if (session.expiresAt < Date.now()) {
      await destroyMemberSession();
      return null;
    }

    const { data: member, error } = await createAdminClient()
      .from("members")
      .select(
        "status, organization_id, auth_version, email_verified, password_changed, temporary_password, organizations(status)",
      )
      .eq("id", session.memberId)
      .maybeSingle();
    if (error && strict)
      throw new MemberSessionUnavailable(
        "Member session verification is temporarily unavailable.",
      );
    const org = member?.organizations as unknown as { status: string } | null;
    if (
      error ||
      !member ||
      member.organization_id !== session.organizationId ||
      !["active", "approved"].includes(member.status) ||
      !org ||
      !["active", "approved"].includes(org.status) ||
      (member.auth_version || 0) !== (session.authVersion || 0)
    )
      return null;
    if (!member.email_verified) return null;
    return {
      ...session,
      requirePasswordChange:
        !!member.temporary_password && !member.password_changed,
    };
  } catch (error) {
    if (error instanceof MemberSessionUnavailable) throw error;
    return null;
  }
}

export async function destroyMemberSession() {
  const cookieStore = await cookies();
  cookieStore.delete("member_session");
}
