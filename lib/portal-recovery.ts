import { BASE_DOMAIN, tenantSubdomain } from "@/lib/cooperative-domain-policy";
import { isInfrastructurePath } from "@/lib/portal-domains";

const home = "https://" + BASE_DOMAIN;

// Nested www addresses require their own TLS certificate. Only map public
// entry points, never replay a POST or forward a recovery token or query.
export function wwwPortalDestination(host: string, path: string) {
  if (!host.startsWith("www.")) return null;
  const canonical = host.slice(4);
  if (!tenantSubdomain(canonical)) return null;
  if (path === "/auth/register-org") return home + path;
  if (["/", "/login", "/member", "/staff"].includes(path))
    return "https://" + canonical + path;
  return home + "/find-cooperative";
}

export function isPortalNavigation(request: Request, path: string) {
  if (!["GET", "HEAD"].includes(request.method) || isInfrastructurePath(path))
    return false;
  const destination = request.headers.get("sec-fetch-dest");
  if (destination && destination !== "document" && destination !== "iframe")
    return false;
  const accept = request.headers.get("accept");
  return (
    !request.headers.has("rsc") &&
    (!accept || accept.includes("text/html") || accept === "*/*")
  );
}

// The normal layout resolves the tenant again. Serve this document directly
// from middleware so a missing portal never needs a session, JS or a database.
export function portalRecovery(status: 404 | 503, head: boolean) {
  const retry = status === 503;
  const title = retry
    ? "Please try again shortly"
    : "We couldn’t find this cooperative";
  const message = retry
    ? "We’re having trouble opening this portal. Try again in a moment or contact support if the problem continues."
    : "Check the spelling of the web address, or use your Cooperative ID to find the right sign-in page.";
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} | CoovantaOS</title>
<link rel="icon" href="/coovantaos-mark.png">
<style>
*{box-sizing:border-box}
body{margin:0;background:radial-gradient(ellipse at top,#e2eeff,transparent 62%),#f6f9fe;color:#0a2454;font:16px/1.55 Poppins,system-ui,sans-serif}
main{display:grid;place-content:center;min-height:100vh;min-height:100svh;padding:32px 16px;text-align:center}
a{color:#064bc4;font-weight:600;text-decoration:none}
a:hover{text-decoration:underline}
a:focus-visible{outline:3px solid #3374ed;outline-offset:4px}
.brand{display:inline-flex;align-items:center;gap:9px;color:#081f49;font-size:22px;letter-spacing:-.8px;font-weight:750;justify-self:center}
.brand b{color:#0954d8}
article{margin:26px auto 20px;max-width:540px;background:white;padding:clamp(26px,6vw,48px) clamp(20px,5vw,46px);border:1px solid #dce7f7;border-radius:24px;box-shadow:0 16px 56px -24px #09367638}
.icon{display:grid;place-items:center;margin:0 auto 24px;width:72px;height:72px;border:1px solid #d7e6ff;background:#eef5ff;color:#0956d4;border-radius:22px;transform:rotate(-5deg)}
svg{transform:rotate(5deg)}
h1{font-size:clamp(25px,5vw,34px);line-height:1.18;letter-spacing:-.035em;text-wrap:balance;margin:0}
p{color:#50617c;margin:16px auto 28px;text-wrap:pretty}
.primary{display:flex;align-items:center;justify-content:center;gap:12px;padding:14px;border-radius:12px;color:white;background:#0751cf}
.primary:hover{background:#053eaa;text-decoration:none}
.secondary{display:inline-block;padding:12px 10px 0;margin-top:6px;font-size:15px}
footer{font-size:14px;color:#50617c}
@media(max-width:380px){p,.primary{font-size:15px}}
</style>
</head>
<body>
<main>
<a class="brand" href="${home}/" aria-label="CoovantaOS home"><img src="/coovantaos-mark.png" width="38" height="38" alt=""><span>Coovanta<b>OS</b></span></a>
<article>
<div class="icon" aria-hidden="true"><svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
${retry ? '<path d="M3 11a9 9 0 1 1 2 7M3 4v7h7"/>' : '<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6M7 10h6"/>'}
</svg></div>
<h1>${title}</h1>
<p>${message}</p>
<a class="primary" href="${retry ? "/" : home + "/find-cooperative"}">${retry ? "Try again" : "Find your cooperative"} <span aria-hidden="true">→</span></a>
<a class="secondary" href="${home}/${retry ? "" : "auth/register-org"}">${retry ? "Go to CoovantaOS" : "Register a cooperative"}</a>
</article>
<footer>Need help? <a href="${home}/contact">Contact support</a></footer>
</main>
</body></html>`;
  return new Response(head ? null : html, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy":
        "default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex, nofollow",
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
      ...(retry ? { "Retry-After": "60" } : {}),
    },
  });
}
