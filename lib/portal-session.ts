import { readAuthCookie } from "@/lib/auth-cookie-options";
import { cookies } from "next/headers";
import { jwtVerify } from "jose";
import { sessionSecret, SESSION_ISSUER } from "@/lib/session-secret";
import { sessionDeadline, sessionWithinLimit } from "@/lib/session-lifetime";
const portals = {
  member: ["member_session", "member", "member"],
  staff: ["staff_session", "staff", "staff"],
  platform: ["super_admin_session", "super-admin", "super-admin"],
  cooperative: ["cooperative_id_login", "cooperative-id", "staff"],
} as const;
export type SessionPortal = keyof typeof portals;
export async function portalSession(portal: SessionPortal) {
  const [name, audience, key] = portals[portal];
  const value = (await readAuthCookie(await cookies(), name))?.value;
  if (!value) return null;
  try {
    const { payload } = await jwtVerify(value, sessionSecret(key), {
      issuer: SESSION_ISSUER,
      audience,
      algorithms: ["HS256"],
    });
    return sessionWithinLimit(payload)
      ? { payload, expiresAt: sessionDeadline(payload) }
      : null;
  } catch {
    return null;
  }
}
