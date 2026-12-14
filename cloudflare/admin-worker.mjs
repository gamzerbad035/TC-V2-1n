// Cloudflare Access must cover all traffic. Bind ADMIN_PROXY_KEY as a secret.
const site = "https://coovantaos-access.coovantaos.workers.dev";
const origin =
  "https://console-0d8b6534b6fbcac2f94d54ddfe9c968e.coovantaos.com.ng";
const enc = new TextEncoder();
const deny = () =>
  new Response("Not found", {
    status: 404,
    headers: { "Cache-Control": "private, no-store" },
  });

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const jwt = request.headers.get("cf-access-jwt-assertion");
    if (
      url.origin !== site ||
      !jwt ||
      !/^[a-f0-9]{64}$/.test(env.ADMIN_PROXY_KEY || "")
    )
      return deny();
    const source = request.headers.get("origin");
    const read = request.method === "GET" || request.method === "HEAD";
    if ((!read || source) && source !== site) return deny();
    const target = new URL(origin);
    target.pathname = url.pathname;
    target.search = url.search;
    const headers = new Headers();
    for (const name of [
      "accept",
      "accept-language",
      "user-agent",
      "content-type",
      "rsc",
      "next-router-prefetch",
      "next-router-state-tree",
      "next-url",
      "next-action",
      "next-router-segment-prefetch",
      "range",
      "if-range",
    ]) {
      const value = request.headers.get(name);
      if (value) headers.set(name, value);
    }
    if (source) headers.set("origin", origin);
    const cookies = (request.headers.get("cookie") || "")
      .split(/;\s*/)
      .filter((c) => !/^(__cf|cf_|CF_)/i.test(c));
    if (cookies.length) headers.set("cookie", cookies.join("; "));
    const ts = String(Date.now());
    const resource = request.method + " " + target.pathname;
    const key = await crypto.subtle.importKey(
      "raw",
      enc.encode(env.ADMIN_PROXY_KEY),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"],
    );
    const mac = await crypto.subtle.sign(
      "HMAC",
      key,
      enc.encode([ts, resource, jwt].join("\n")),
    );
    const hex = Array.from(new Uint8Array(mac), (b) =>
      b.toString(16).padStart(2, "0"),
    ).join("");
    headers.set("x-coovanta-proof", ts + "." + hex);
    headers.set("x-coovanta-resource", resource);
    headers.set("x-coovanta-assertion", jwt);
    const response = await fetch(target.href, {
      method: request.method,
      body: read ? undefined : request.body,
      headers,
      redirect: "manual",
      cache: "no-store",
    });
    const out = new Headers(response.headers);
    const location = out.get("location");
    if (location) {
      const next = new URL(location, target);
      if (next.origin === origin)
        out.set("location", site + next.pathname + next.search + next.hash);
      else if (next.origin !== "https://www.coovantaos.com.ng" || !read)
        return deny();
    }
    for (const name of [...out.keys()]) {
      if (
        /^(x-coovanta-|x-middleware-|cf-access-|access-control-allow-|x-nextjs-rewrite)/i.test(
          name,
        )
      )
        out.delete(name);
    }
    out.set("Cache-Control", "private, no-store");
    out.set("X-Frame-Options", "DENY");
    out.set("Referrer-Policy", "no-referrer");
    return new Response(response.body, {
      status: response.status,
      headers: out,
    });
  },
};
