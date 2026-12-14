import { headers } from "next/headers";
import { scopedCookieName, sharedCookieOptions } from "@/lib/portal-domains";
import type { cookies } from "next/headers";
type Jar = Awaited<ReturnType<typeof cookies>>;
export async function authCookieHost() {
  return (await headers()).get("host") || "";
}
export async function authCookieOptions() {
  return sharedCookieOptions(await authCookieHost());
}
export async function readAuthCookie(jar: Pick<Jar, "get">, name: string) {
  return jar.get(scopedCookieName(name, await authCookieHost()));
}
export async function writeAuthCookie(
  jar: Pick<Jar, "set">,
  name: string,
  value: string,
  options: Parameters<Jar["set"]>[2] = {},
) {
  const host = await authCookieHost();
  jar.set(scopedCookieName(name, host), value, {
    ...options,
    ...sharedCookieOptions(host),
  });
}
export async function clearAuthCookie(
  jar: Pick<Jar, "delete" | "set">,
  name: string,
) {
  const host = await authCookieHost();
  if (!sharedCookieOptions(host).domain) {
    jar.delete(scopedCookieName(name, host));
    return;
  }
  jar.set(scopedCookieName(name, host), "", {
    httpOnly: true,
    sameSite: "lax",
    ...sharedCookieOptions(host),
    maxAge: 0,
    expires: new Date(0),
  });
}
