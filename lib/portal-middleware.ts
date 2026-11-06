import { NextRequest, NextResponse } from "next/server";
import {
  domainRouting,
  portalHref,
  trustedHostname,
} from "@/lib/portal-domains";
import { updateSession } from "@/lib/supabase/proxy";
export async function portalMiddleware(request: NextRequest) {
  const host = request.headers.get("host") || request.nextUrl.host;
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
