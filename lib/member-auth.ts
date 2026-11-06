import { tenantMatchesOrganization } from "@/lib/tenant-host";
import { readAuthCookie, writeAuthCookie, clearAuthCookie } from "@/lib/auth-cookie-options";
import { SESSION_SECONDS, SESSION_MS, sessionWithinLimit } from "@/lib/session-lifetime";
import { createAdminClient } from "@/lib/supabase/server";
import { sessionSecret, SESSION_ISSUER } from "@/lib/session-secret";
import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";

const SESSION_DURATION = SESSION_MS;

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
    .setExpirationTime("12h")
    .setIssuer(SESSION_ISSUER)
    .setAudience("member")
    .sign(sessionSecret("member"));

  const cookieStore = await cookies();
  await writeAuthCookie(cookieStore, "member_session", token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: SESSION_DURATION / 1000,
    path: "/",
  });

  return session;
}

class MemberSessionUnavailable extends Error {}
type SessionMemberRecord = {
  status: string;
  organization_id: string;
  auth_version: number | null;
  email_verified: boolean | null;
  password_changed: boolean | null;
  temporary_password: string | null;
  organizations?: unknown;
};

export async function getMemberSession(
  strict = false,
  identityOnly = false,
): Promise<MemberSession | null> {
  let lookupStarted = false;
  try {
    const cookieStore = await cookies();
    const token = (await readAuthCookie(cookieStore, "member_session"))?.value;

    if (!token) {
      return null;
    }

    const { payload } = await jwtVerify(token, sessionSecret("member"), {
      issuer: SESSION_ISSUER,
      audience: "member",
      algorithms: ["HS256"],
    });
    const session = payload as unknown as MemberSession;

    if (
      typeof session.memberId !== "string" ||
      !session.memberId ||
      typeof session.organizationId !== "string" ||
      !session.organizationId ||
      !Number.isFinite(session.expiresAt)
    )
      return null;

    // Check expiration
    if (!sessionWithinLimit(payload)) {
      await destroyMemberSession();
      return null;
    }

    lookupStarted = true;
    const db = createAdminClient();
    const initial = await db
      .from("members")
      .select(
        "status, organization_id, auth_version, email_verified, password_changed, temporary_password, organizations(status)",
      )
      .eq("id", session.memberId)
      .maybeSingle();
    let member: SessionMemberRecord | null = initial.data;
    let error = initial.error;
    // Some PostgREST schema caches cannot resolve embedded relationships. Keep
    // the same signed tenant checks when reading the organisation separately.
    if (error?.code === "PGRST200" || error?.code === "PGRST201") {
      const result = await db
        .from("members")
        .select(
          "status,organization_id,auth_version,email_verified,password_changed,temporary_password",
        )
        .eq("id", session.memberId)
        .maybeSingle();
      member = result.data;
      error = result.error;
      if (
        !error &&
        member &&
        member.organization_id === session.organizationId
      ) {
        const organization = await db
          .from("organizations")
          .select("status")
          .eq("id", session.organizationId)
          .maybeSingle();
        error = organization.error;
        member = { ...member, organizations: organization.data };
      }
    }
    if (error?.code === "22P02") return null; // Malformed legacy identifier, never a valid session.
    if (error && strict) {
      console.error("Member session lookup unavailable", {
        code: error.code || "REQUEST_FAILED",
      });
      throw new MemberSessionUnavailable(
        "Member session verification is temporarily unavailable.",
      );
    }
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
    if (!identityOnly && !(await tenantMatchesOrganization(session.organizationId))) return null;
    return {
      ...session,
      requirePasswordChange:
        !!member.temporary_password && !member.password_changed,
    };
  } catch (error) {
    if (error instanceof MemberSessionUnavailable) throw error;
    if (strict && lookupStarted) {
      console.error("Member session lookup unavailable", {
        code: "REQUEST_FAILED",
      });
      throw new MemberSessionUnavailable(
        "Member session verification is temporarily unavailable.",
      );
    }
    return null;
  }
}

export async function destroyMemberSession() {
  const cookieStore = await cookies();
  await clearAuthCookie(cookieStore, "member_session");
}
