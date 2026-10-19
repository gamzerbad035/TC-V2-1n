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
    .setExpirationTime("8h")
    .sign(sessionSecret("staff"));
  (await cookies()).set(COOPERATIVE_LOGIN_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 28800,
  });
}
export async function validCooperativeLogin(
  s: SupabaseClient,
  user: User,
  org: string,
  token?: string,
) {
  try {
    const value =
      token ?? (await cookies()).get(COOPERATIVE_LOGIN_COOKIE)?.value;
    if (!value) return false;
    const { payload } = await jwtVerify(value, sessionSecret("staff"), {
      issuer: SESSION_ISSUER,
      audience: "cooperative-id",
      algorithms: ["HS256"],
    });
    // getUser() must have validated the user before this check. getSession is used only
    // to bind the signed ID-login grant to that validated native authentication session.
    const {
      data: { session },
    } = await s.auth.getSession();
    return (
      !!session &&
      payload.sub === user.id &&
      payload.organizationId === org &&
      payload.sessionId === decodeJwt(session.access_token).session_id
    );
  } catch {
    return false;
  }
}
export async function cooperativeMfaSatisfied(s: SupabaseClient, user: User) {
  if (!user.factors?.some((f) => f.status === "verified")) return true;
  const { data, error } = await s.auth.mfa.getAuthenticatorAssuranceLevel();
  return !error && data?.currentLevel === "aal2";
}
