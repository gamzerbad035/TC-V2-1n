import { isGatewayHost } from "@/lib/admin-gateway";
import {
  BASE_DOMAIN,
  tenantSubdomain,
  privateAdminHostShape,
} from "@/lib/cooperative-domain-policy";
export const MAIN_HOST = "www." + BASE_DOMAIN;
const sharedHosts = [
  BASE_DOMAIN,
  MAIN_HOST,
  "member." + BASE_DOMAIN,
  "cooperative." + BASE_DOMAIN,
  "admin." + BASE_DOMAIN,
];
export function trustedHostname(host: string) {
  const h = host.toLowerCase();
  return sharedHosts.includes(h) ||
    tenantSubdomain(h) ||
    privateAdminHostShape(h)
    ? h
    : null;
}
export function hostPortal(host: string) {
  return privateAdminHostShape(host)
    ? "platform"
    : tenantSubdomain(host)
      ? "cooperative"
      : null;
}
export function signInDestination(host: string) {
  return hostPortal(host) ? "/login" : "/find-cooperative";
}
const cooperativePages: Record<string, string> = {
  "/auth/login": "/login",
  "/auth/forgot-password": "/forgot-password",
  "/auth/reset-password": "/reset-password",
  "/auth/mfa": "/mfa",
};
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
export function applicationPathname(host: string, path: string): string {
  if (isInfrastructurePath(path) || path === "/account") return path;
  if (tenantSubdomain(host)) {
    if (path === "/member") return "/member/login";
    if (path === "/staff-roles") return "/auth/cooperative/staff";
    if (path === "/staff") return "/staff/login";
    if (
      path.startsWith("/member/") ||
      path.startsWith("/staff/") ||
      path.startsWith("/auth/")
    )
      return path;
    const auth = Object.entries(cooperativePages).find(
      ([, clean]) => clean === path,
    );
    return (
      auth?.[0] ??
      (path === "/" ? "/auth/cooperative" : "/auth/cooperative" + path)
    );
  }
  if (privateAdminHostShape(host))
    return path.startsWith("/auth/")
      ? path
      : path === "/"
        ? "/auth/super_admin"
        : "/auth/super_admin" + path;
  return path;
}
const publicPages = new Set([
  "/about",
  "/contact",
  "/privacy",
  "/terms",
  "/pricing",
  "/find-cooperative",
  "/auth/register-org",
  "/auth/registration-status",
  "/auth/registration-success",
]);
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
    !["https:", "http:"].includes(url.protocol) ||
    href.startsWith("#") ||
    href.startsWith("?")
  )
    return href;
  const path = url.pathname;
  if (tenantSubdomain(url.hostname)) {
    if (path === "/member/login") url.pathname = "/member";
    else if (path === "/auth/cooperative/staff") url.pathname = "/staff-roles";
    else if (path === "/staff/login") url.pathname = "/staff";
    else if (
      path === "/auth/cooperative" ||
      path.startsWith("/auth/cooperative/")
    )
      url.pathname = path.slice(17) || "/";
    else if (cooperativePages[path]) url.pathname = cooperativePages[path];
    else if (publicPages.has(path)) {
      url.hostname = MAIN_HOST;
      url.protocol = "https:";
      url.port = "";
    }
  } else if (privateAdminHostShape(url.hostname)) {
    if (path === "/auth/super_admin" || path.startsWith("/auth/super_admin/"))
      url.pathname = path.slice(17) || "/";
    else if (publicPages.has(path)) {
      url.hostname = MAIN_HOST;
      url.protocol = "https:";
      url.port = "";
    }
  } else if (
    path === "/auth/login" ||
    path.startsWith("/member") ||
    path.startsWith("/staff") ||
    path.startsWith("/auth/cooperative")
  ) {
    url.hostname = MAIN_HOST;
    url.pathname = "/find-cooperative";
    url.protocol = "https:";
    url.port = "";
  }
  return url.origin === base.origin
    ? url.pathname + url.search + url.hash
    : url.href;
}
export function domainRouting(
  url: URL,
  host: string,
): { redirect: string | null; internalPath: string | null } | null {
  if (!trustedHostname(host) || isInfrastructurePath(url.pathname)) return null;
  const original = new URL(url.pathname + url.search, "https://" + host);
  const canonical = new URL(
    portalHref(original.pathname + original.search, original.origin),
    original,
  );
  if (canonical.href !== original.href)
    return { redirect: canonical.href, internalPath: null };
  const internalPath = applicationPathname(host, url.pathname);
  return internalPath === url.pathname
    ? null
    : { redirect: null, internalPath };
}
export function sharedCookieOptions(host: string) {
  if (isGatewayHost(host)) return { secure: true, path: "/" };
  return trustedHostname(host)
    ? { domain: "." + BASE_DOMAIN, secure: true, path: "/" }
    : {};
}
export function scopedCookieName(name: string, host: string) {
  return trustedHostname(host) ? name + "_shared" : name;
}
export function supabaseCookieOptions(host: string) {
  if (isGatewayHost(host))
    return {
      secure: true,
      path: "/",
      sameSite: "lax" as const,
      name: "coovanta-console-auth",
    };
  return trustedHostname(host)
    ? {
        ...sharedCookieOptions(host),
        name: "trustcoop-shared-auth",
        sameSite: "lax" as const,
      }
    : {};
}

// Legacy entry pages help visitors find their tenant; credentials and recovery
// tokens must never be forwarded to a different origin.
export function legacyPortalDestination(
  host: string,
  path: string,
  method: string,
): string | null {
  if (!["GET", "HEAD"].includes(method)) return null;
  if (!["cooperative." + BASE_DOMAIN, "member." + BASE_DOMAIN].includes(host))
    return null;
  if (
    ![
      "/",
      "/login",
      "/auth/login",
      "/member",
      "/member/login",
      "/staff",
      "/staff/login",
    ].includes(path)
  )
    return null;
  return `https://${MAIN_HOST}/find-cooperative`;
}
