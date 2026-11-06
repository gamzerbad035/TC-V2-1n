import { tenantMatchesOrganization } from "@/lib/tenant-host";
import { readAuthCookie, writeAuthCookie, clearAuthCookie } from "@/lib/auth-cookie-options";
import { SESSION_SECONDS, SESSION_MS, sessionWithinLimit } from "@/lib/session-lifetime";
import { SignJWT, jwtVerify, decodeJwt } from "jose";
import { cookies } from "next/headers";
import { sessionSecret, SESSION_ISSUER } from "@/lib/session-secret";
import type { SupabaseClient, User } from "@supabase/supabase-js";
export const COOPERATIVE_LOGIN_COOKIE = "cooperative_id_login";
export async function issueCooperativeLogin(
  userId: string,
  organizationId: string,
  accessToken: string,
) {
  const sessionId = decodeJwt(accessToken).session_id;
  if (typeof sessionId !== "string")
    throw Error("Missing authentication session");
  const token = await new SignJWT({ organizationId, sessionId })
    .setSubject(userId)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer(SESSION_ISSUER)
    .setAudience("cooperative-id")
    .setIssuedAt()
    .setExpirationTime("12h")
    .sign(sessionSecret("staff"));
  await writeAuthCookie(await cookies(), COOPERATIVE_LOGIN_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_SECONDS,
  });
}
export async function cooperativeLoginScope(
  s: SupabaseClient,
  user: User,
  token?: string,
  identityOnly = false,
): Promise<string | null> {
  try {
    const value =
      token ?? (await readAuthCookie(await cookies(), COOPERATIVE_LOGIN_COOKIE))?.value;
    if (!value) return null;
    const { payload } = await jwtVerify(value, sessionSecret("staff"), {
      issuer: SESSION_ISSUER,
      audience: "cooperative-id",
      algorithms: ["HS256"],
    });
    if (!sessionWithinLimit(payload)) return null;
    const {
      data: { session },
    } = await s.auth.getSession();
    if (typeof payload.organizationId !== "string" || (!identityOnly && !(await tenantMatchesOrganization(payload.organizationId)))) return null;
    return session &&
      payload.sub === user.id &&
      payload.sessionId === decodeJwt(session.access_token).session_id &&
      typeof payload.organizationId === "string"
      ? payload.organizationId
      : null;
  } catch {
    return null;
  }
}
export async function validCooperativeLogin(
  s: SupabaseClient,
  user: User,
  org: string,
  token?: string,
) {
  return (await cooperativeLoginScope(s, user, token)) === org;
}
export async function cooperativeMfaSatisfied(s: SupabaseClient, user: User) {
  if (!user.factors?.some((f) => f.status === "verified")) return true;
  const { data, error } = await s.auth.mfa.getAuthenticatorAssuranceLevel();
  return !error && data?.currentLevel === "aal2";
}
