/** Compare browser Origin with the request's actual Host, not Next's bind address.
 * Ignore forwarded-host headers: an untrusted caller can supply them.
 */
export function hasSameRequestOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return true; // Webhooks/cron are authenticated by their own handlers.
  try {
    const url = new URL(request.url);
    const host = request.headers.get("host") || url.host;
    const target = new URL(`${url.protocol}//${host}`);
    const source = new URL(origin);
    if (
      !["http:", "https:"].includes(url.protocol) ||
      target.host !== host ||
      target.username ||
      target.password ||
      origin !== source.origin
    )
      return false;
    return source.origin === target.origin;
  } catch {
    return false;
  }
}
