/** Exact allowlist: unknown hosts, localhost and deployment previews keep path routing. */
export const MAIN_HOST = "www.trustcoopapp.com";
export const PORTAL_HOSTS = {
  member: "member.trustcoopapp.com",
  cooperative: "cooperative.trustcoopapp.com",
  platform: "admin.trustcoopapp.com",
} as const;
export type DomainPortal = keyof typeof PORTAL_HOSTS;
export const TRUSTED_HOSTS = [
  "trustcoopapp.com",
  MAIN_HOST,
  ...Object.values(PORTAL_HOSTS),
];
export function trustedHostname(host: string) {
  const value = host.toLowerCase();
  return TRUSTED_HOSTS.includes(value) ? value : null;
}
export function hostPortal(host: string): DomainPortal | null {
  return (
    (Object.keys(PORTAL_HOSTS) as DomainPortal[]).find(
      (p) => PORTAL_HOSTS[p] === host.toLowerCase(),
    ) ?? null
  );
}
const cooperativePages: Record<string, string> = {
  "/auth/login": "/login",
  "/auth/register-org": "/register",
  "/auth/forgot-password": "/forgot-password",
  "/auth/reset-password": "/reset-password",
  "/auth/mfa": "/mfa",
  "/auth/registration-status": "/registration-status",
  "/auth/registration-success": "/registration-success",
};
function legacyLocation(path: string): { host: string; path: string } | null {
  if (path === "/member" || path.startsWith("/member/"))
    return {
      host: PORTAL_HOSTS.member,
      path: path === "/member" ? "/" : path.slice(7),
    };
  if (path === "/auth/cooperative" || path.startsWith("/auth/cooperative/"))
    return { host: PORTAL_HOSTS.cooperative, path: path.slice(17) || "/" };
  if (path === "/auth/super_admin" || path.startsWith("/auth/super_admin/"))
    return { host: PORTAL_HOSTS.platform, path: path.slice(17) || "/" };
  if (cooperativePages[path])
    return { host: PORTAL_HOSTS.cooperative, path: cooperativePages[path] };
  if (path === "/staff" || path.startsWith("/staff/"))
    return { host: MAIN_HOST, path };
  return null;
}
/** The logical route is used by server authorization and client navigation state. */
export function applicationPathname(host: string, path: string): string {
  if (legacyLocation(path) || path === "/account" || isInfrastructurePath(path))
    return path;
  const portal = hostPortal(host);
  if (portal === "member")
    return path === "/" ? "/member/dashboard" : "/member" + path;
  if (portal === "cooperative") {
    const auth = Object.entries(cooperativePages).find(
      ([, clean]) => clean === path,
    );
    return (
      auth?.[0] ??
      (path === "/" ? "/auth/cooperative" : "/auth/cooperative" + path)
    );
  }
  if (portal === "platform")
    return path === "/" ? "/auth/super_admin" : "/auth/super_admin" + path;
  return path;
}
export function isInfrastructurePath(path: string) {
  return (
    path === "/api" ||
    path.startsWith("/api/") ||
    path.startsWith("/_next/") ||
    path.startsWith("/.well-known/") ||
    path === "/auth/confirm" ||
    /\.[a-z0-9]+$/i.test(path)
  );
}
const publicPages = new Set([
  "/about",
  "/contact",
  "/privacy",
  "/terms",
  "/pricing",
  "/subscription-expired",
]);
/** Canonicalize only recognized TrustCoop origins, preserving signed query strings. */
export function portalHref(href: string, origin: string): string {
  let base: URL, url: URL;
  try {
    base = new URL(origin);
    url = new URL(href, base);
  } catch {
    return href;
  }
  if (
    !trustedHostname(base.host) ||
    !trustedHostname(url.host) ||
    !["http:", "https:"].includes(url.protocol)
  )
    return href;
  if (href.startsWith("#") || href.startsWith("?")) return href;
  const loc = legacyLocation(url.pathname);
  if (loc) {
    url.hostname = loc.host;
    url.port = "";
    url.protocol = "https:";
    url.pathname = loc.path;
  } else if (hostPortal(url.hostname) && publicPages.has(url.pathname)) {
    url.hostname = MAIN_HOST;
    url.protocol = "https:";
  }
  return url.origin === base.origin
    ? url.pathname + url.search + url.hash
    : url.href;
}
export function domainRouting(url: URL, host: string) {
  const hostname = trustedHostname(host);
  if (!hostname || isInfrastructurePath(url.pathname)) return null;
  const original = new URL(url.pathname + url.search, "https://" + hostname);
  const canonical = new URL(
    portalHref(original.pathname + original.search, original.origin),
    original.origin,
  );
  if (canonical.href !== original.href)
    return { redirect: canonical.href, internalPath: null };
  const internalPath = applicationPathname(hostname, url.pathname);
  return internalPath !== url.pathname
    ? { redirect: null, internalPath }
    : null;
}
/** A shared parent domain preserves one verified browser identity across the portals. */
export function sharedCookieOptions(host: string) {
  return trustedHostname(host)
    ? { domain: ".trustcoopapp.com", secure: true, path: "/" }
    : {};
}
export function scopedCookieName(name: string, host: string) {
  // A fresh namespace avoids collisions with old host-only cookies after rollout.
  return trustedHostname(host) ? name + "_shared" : name;
}
export function supabaseCookieOptions(host: string) {
  return trustedHostname(host)
    ? {
        ...sharedCookieOptions(host),
        name: "trustcoop-shared-auth",
        sameSite: "lax" as const,
      }
    : {};
}
