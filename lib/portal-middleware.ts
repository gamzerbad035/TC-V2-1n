import { staffHost } from "@/lib/desk/host";
import { platformNetworkAllowed } from "@/lib/platform-network";
import {
  resolveHostTenant,
  requiresTenantHost,
  platformHostAllowed,
  TenantHostError,
} from "@/lib/tenant-host";
import {
  BASE_DOMAIN,
  tenantSubdomain,
  privateAdminHostShape,
} from "@/lib/cooperative-domain-policy";
import { NextRequest, NextResponse } from "next/server";
import {
  legacyPortalDestination,
  domainRouting,
  portalHref,
  trustedHostname,
  isInfrastructurePath,
} from "@/lib/portal-domains";
import {
  isPortalNavigation,
  portalRecovery,
  wwwPortalDestination,
} from "@/lib/portal-recovery";
import { updateSession } from "@/lib/supabase/proxy";
export async function portalMiddleware(request: NextRequest) {
  const host = (
    request.headers.get("host") || request.nextUrl.host
  ).toLowerCase();
  const path = request.nextUrl.pathname.replace(/\/+$/, "") || "/";
  const deskPath = /^\/(?:api\/)?desk(?:\/|$)/.test(path);
  if (staffHost(host)) {
    const result =
      path === "/"
        ? NextResponse.redirect("https://" + host + "/desk", 307)
        : deskPath || path === "/manifest.json"
          ? NextResponse.next()
          : new NextResponse("Not found", { status: 404 });
    result.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
    result.headers.set("Referrer-Policy", "no-referrer");
    result.headers.set("Cache-Control", "private, no-store");
    result.headers.set(
      "Content-Security-Policy",
      "frame-ancestors 'none'; form-action 'self'; base-uri 'self'",
    );
    return result;
  }
  if (deskPath || (host.startsWith("desk-") && host.split(".")[0].length > 40))
    return new NextResponse("Not found", { status: 404 });
  const tenantLabel = tenantSubdomain(host);
  const privateHost = privateAdminHostShape(host) && platformHostAllowed(host);
  const strict = requiresTenantHost(host);
  const platformPath =
    path.startsWith("/auth/super_admin") ||
    path.startsWith("/api/super_admin/") ||
    path.startsWith("/api/admin/");
  // Check the whole administrative origin before redirects, rewrites,
  // session refreshes or credential handling. Cover direct route aliases too.
  if (
    (privateHost || platformPath) &&
    !(await platformNetworkAllowed(request.headers, host, request))
  )
    return new NextResponse("Not found", {
      status: 404,
      headers: { "Cache-Control": "private, no-store" },
    });
  // A www prefix on a portal is a separate host. Never serve the
  // application there or redirect API requests and form submissions.
  if (
    host.startsWith("www.") &&
    host.endsWith("." + BASE_DOMAIN) &&
    host !== "www." + BASE_DOMAIN
  ) {
    const target = wwwPortalDestination(host, path);
    if (!target || !isPortalNavigation(request, path))
      return new NextResponse("Not found", { status: 404 });
    return NextResponse.redirect(target + "#", {
      status: 302,
      headers: {
        "Cache-Control": "private, no-store",
        "Referrer-Policy": "no-referrer",
      },
    });
  }
  const accountPath =
    path === "/auth/login" ||
    path.startsWith("/auth/cooperative") ||
    path === "/member" ||
    path.startsWith("/member/") ||
    path === "/staff" ||
    path.startsWith("/staff/");
  const accountApi =
    path.startsWith("/api/member/") ||
    path.startsWith("/api/staff/") ||
    [
      "/api/auth/cooperative-login",
      "/api/auth/cooperative-mfa",
      "/api/auth/resolve-role",
      "/api/cooperative/forgot-password",
      "/api/cooperative/reset-password",
    ].includes(path);
  const retiredPortalHost = [
    "member." + BASE_DOMAIN,
    "cooperative." + BASE_DOMAIN,
    "admin." + BASE_DOMAIN,
  ].includes(host);
  // Invalid or reserved labels must not look like a new cooperative.
  if (
    strict &&
    !platformPath &&
    !tenantLabel &&
    !privateHost &&
    !retiredPortalHost &&
    host.endsWith("." + BASE_DOMAIN) &&
    host !== "www." + BASE_DOMAIN &&
    !host.startsWith("console-") &&
    isPortalNavigation(request, path)
  )
    return portalRecovery(404, request.method === "HEAD");
  const legacyDestination = legacyPortalDestination(host, path, request.method);
  if (strict && legacyDestination)
    return NextResponse.redirect(legacyDestination, 307);
  if (strict && retiredPortalHost && !isInfrastructurePath(path))
    return new NextResponse("Not found", {
      status: 404,
      headers: { "Cache-Control": "private, no-store" },
    });
  if (
    strict &&
    ((platformPath && !privateHost) ||
      ((accountPath || accountApi) && !tenantLabel && !privateHost) ||
      (privateAdminHostShape(host) && !privateHost))
  )
    return new NextResponse("Not found", {
      status: 404,
      headers: { "Cache-Control": "private, no-store" },
    });
  if (strict && tenantLabel) {
    try {
      await resolveHostTenant(host);
    } catch (error) {
      const status = error instanceof TenantHostError ? error.status : 503;
      if (
        (status === 404 || status === 503) &&
        isPortalNavigation(request, path)
      )
        return portalRecovery(status, request.method === "HEAD");
      return new NextResponse(
        error instanceof TenantHostError
          ? error.message
          : "Cooperative access is temporarily unavailable.",
        {
          status,
          headers: { "Cache-Control": "private, no-store" },
        },
      );
    }
  }
  const routing = domainRouting(request.nextUrl, host);
  // Do not redirect mutations or API calls across origins.
  if (routing?.redirect && ["GET", "HEAD"].includes(request.method))
    return NextResponse.redirect(routing.redirect, 307);
  const internal = request.nextUrl.clone();
  if (routing?.internalPath) internal.pathname = routing.internalPath;
  const checkedRequest = routing?.internalPath
    ? new NextRequest(internal, request)
    : request;
  const checked = await updateSession(checkedRequest);
  if (privateHost) {
    checked.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
    checked.headers.set("Referrer-Policy", "no-referrer");
  }
  const location = checked.headers.get("location");
  if (location && trustedHostname(host)) {
    const target = new URL(location, request.url);
    // Next's bind address can differ from Host (also during local integration tests).
    if (target.origin === request.nextUrl.origin) {
      target.hostname = host;
      target.port = "";
      target.protocol = "https:";
    }
    checked.headers.set(
      "location",
      new URL(portalHref(target.href, "https://" + host), "https://" + host)
        .href,
    );
  }
  if (!routing?.internalPath || !checked.headers.has("x-middleware-next"))
    return checked;
  const response = NextResponse.rewrite(internal, {
    request: { headers: checkedRequest.headers },
  });
  checked.headers.forEach((value, key) => {
    if (key !== "x-middleware-next" && key !== "set-cookie")
      response.headers.set(key, value);
  });
  checked.cookies.getAll().forEach((cookie) => response.cookies.set(cookie));
  return response;
}
