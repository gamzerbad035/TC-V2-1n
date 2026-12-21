import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { writeFileSync, unlinkSync } from "node:fs";
import { pathToFileURL } from "node:url";
const root = new URL("../", import.meta.url).pathname;
async function bundle(entry, mocks = {}) {
  const r = await build({
    stdin: { contents: entry, resolveDir: root, loader: "tsx" },
    bundle: true,
    write: false,
    platform: "node",
    format: "esm",
    alias: { "next/server": "next/server.js" },
    external: ["next/server.js"],
    tsconfig: root + "tsconfig.json",
    banner: {
      js: 'import {createRequire} from "node:module";const require=createRequire(import.meta.url);',
    },
    plugins: [
      {
        name: "mocks",
        setup(b) {
          b.onResolve({ filter: /.*/ }, (a) =>
            a.path in mocks ? { path: a.path, namespace: "mock" } : null,
          );
          b.onLoad({ filter: /.*/, namespace: "mock" }, (a) => ({
            contents: mocks[a.path],
            resolveDir: root,
          }));
        },
      },
    ],
  });
  const p = root + "node_modules/.portal-test-" + crypto.randomUUID() + ".mjs";
  writeFileSync(p, r.outputFiles[0].text);
  try {
    return await import(pathToFileURL(p).href);
  } finally {
    unlinkSync(p);
  }
}
test("each cooperative keeps owner/member/staff paths together and canonicalizes links without dropping queries", async () => {
  const m = await bundle(
    "export * from './lib/portal-domains';export * from './lib/cooperative-domain-policy'",
  );
  assert.equal(m.signInDestination("coovantaos.com.ng"), "/find-cooperative");
  assert.equal(m.signInDestination("www.coovantaos.com.ng"), "/find-cooperative");
  assert.equal(m.signInDestination("unity.coovantaos.com.ng"), "/login");
  for (const [path, internal] of [
    ["/", "/auth/cooperative"],
    ["/login", "/auth/login"],
    ["/settings/payments", "/auth/cooperative/settings/payments"],
    ["/member", "/member/login"],
    ["/member/wallet", "/member/wallet"],
    ["/staff", "/staff/login"],
    ["/staff-roles", "/auth/cooperative/staff"],
    ["/staff/loan-control", "/staff/loan-control"],
  ])
    assert.equal(
      m.applicationPathname("unity.coovantaos.com.ng", path),
      internal,
    );
  assert.equal(
    m.portalHref(
      "/auth/cooperative/subscription?reference=TCPLAN-123&trxref=123",
      "https://unity.coovantaos.com.ng",
    ),
    "/subscription?reference=TCPLAN-123&trxref=123",
  );
  assert.equal(
    m.portalHref("/member/login", "https://unity.coovantaos.com.ng"),
    "/member",
  );
  assert.equal(
    m.portalHref("/staff/login", "https://unity.coovantaos.com.ng"),
    "/staff",
  );
  assert.equal(
    m.portalHref("/auth/login", "https://www.coovantaos.com.ng"),
    "/find-cooperative",
  );
  for (const host of [
    "localhost:44787",
    "127.0.0.1:44787",
    "branch.vercel.app",
    "unity.coovantaos.com.ng.evil.test",
    "unity.coovantaos.com.ng:8443",
  ])
    assert.equal(
      m.domainRouting(new URL("https://" + host + "/auth/cooperative"), host),
      null,
    );
  for (const name of [
    "admin",
    "www",
    "member",
    "staff",
    "cooperative",
    "-unity",
    "unity-",
    "un",
    "Unity",
    "console-01234567890123456789012345678901",
    "foo.bar",
  ])
    assert.equal(m.validCooperativeSubdomain(name), false, name);
  assert.equal(m.validCooperativeSubdomain("unity-2026"), true);
  for (const path of [
    "/api/member/wallet/deposit",
    "/api/webhooks/paystack/cooperative/id",
    "/api/cron/process-savings",
    "/_next/static/chunk.js",
    "/auth/confirm",
  ])
    assert.equal(
      m.domainRouting(
        new URL("https://unity.coovantaos.com.ng" + path),
        "unity.coovantaos.com.ng",
      ),
      null,
    );
});
test("shared cookies span approved first-party tenant hosts and use the same domain on logout", async () => {
  const s = { host: "unity.coovantaos.com.ng", values: new Map(), writes: [] };
  globalThis.__portalCookies = s;
  const m = await bundle(
    "export * from './lib/auth-cookie-options';export {supabaseCookieOptions} from './lib/portal-domains'",
    {
      "next/headers": `export const headers=async()=>new Headers({host:globalThis.__portalCookies.host})`,
    },
  );
  const jar = {
    get: (n) => (s.values.has(n) ? { value: s.values.get(n) } : undefined),
    set: (...a) => {
      s.writes.push(a);
      s.values.set(a[0], a[1]);
    },
    delete: (n) => s.values.delete(n),
  };
  s.values.set("member_session", "legacy");
  assert.equal(await m.readAuthCookie(jar, "member_session"), undefined);
  await m.writeAuthCookie(jar, "member_session", "signed", {
    httpOnly: true,
    maxAge: 43200,
    sameSite: "lax",
  });
  assert.equal(s.writes[0][0], "member_session_shared");
  assert.equal(s.writes[0][2].domain, ".coovantaos.com.ng");
  assert.equal(s.writes[0][2].secure, true);
  s.host = "another-cooperative.coovantaos.com.ng";
  assert.equal((await m.readAuthCookie(jar, "member_session")).value, "signed");
  assert.equal(m.supabaseCookieOptions(s.host).name, "trustcoop-shared-auth");
  await m.clearAuthCookie(jar, "member_session");
  assert.equal(s.writes.at(-1)[2].maxAge, 0);
  assert.equal(s.writes.at(-1)[2].domain, ".coovantaos.com.ng");
  s.host = "localhost:44787";
  await m.writeAuthCookie(jar, "member_session", "local", {});
  assert.equal(s.writes.at(-1)[0], "member_session");
  assert.equal(s.writes.at(-1)[2].domain, undefined);
  delete globalThis.__portalCookies;
});
test("middleware denies shared old login pages/APIs, unknown and pending tenants, and public super-admin links before any authentication work", async () => {
  const s = { paths: [], pending: false, deny: false };
  globalThis.__portalMiddleware = s;
  process.env.SUPER_ADMIN_HOST =
    "console-0123456789abcdef0123456789abcdef.coovantaos.com.ng";
  const m = await bundle(
    "export * from './lib/portal-middleware';export {NextRequest} from 'next/server'",
    {
      "@/lib/tenant-host": `export class TenantHostError extends Error{constructor(m,status=404){super(m);this.status=status}}export const requiresTenantHost=h=>h.endsWith('coovantaos.com.ng');export const platformHostAllowed=h=>h===process.env.SUPER_ADMIN_HOST;export const resolveHostTenant=async h=>{if(globalThis.__portalMiddleware.pending)throw new TenantHostError('Unavailable');return {id:'unity'}}`,
      "@/lib/supabase/proxy": `import {NextResponse} from 'next/server';export async function updateSession(r){globalThis.__portalMiddleware.paths.push(r.nextUrl.pathname);if(globalThis.__portalMiddleware.deny)return NextResponse.redirect(new URL('/member/login?expired=1',r.url));const x=NextResponse.next({request:r});x.headers.set('Cache-Control','private, no-store');x.cookies.set('refreshed','token',{domain:'.coovantaos.com.ng',httpOnly:true,path:'/'});return x;}`,
    },
  );
  const req = (url, method = "GET", headers) =>
    new m.NextRequest(url, { method, headers });
  for (const [host, path] of [
    ["www", "/auth/login"],
    ["www", "/staff/login"],
    ["admin", "/auth/super_admin/login"],
    ["www", "/api/auth/cooperative-login"],
    ["www", "/api/staff/login"],
  ]) {
    const response = await m.portalMiddleware(
      req(
        "https://" + host + ".coovantaos.com.ng" + path,
        path.startsWith("/api/") ? "POST" : "GET",
      ),
    );
    assert.equal(response.status, 404, host + path);
  }
  for (const host of ["cooperative", "member"]) {
    for (const path of ["/", "/login", "/member/login", "/staff/login"]) {
      const response = await m.portalMiddleware(
        req(`https://${host}.coovantaos.com.ng${path}?token=do-not-forward`),
      );
      assert.equal(response.status, 307);
      assert.equal(
        response.headers.get("location"),
        "https://www.coovantaos.com.ng/find-cooperative",
      );
      assert.equal(s.paths.length, 0);
      const mutation = await m.portalMiddleware(
        req(`https://${host}.coovantaos.com.ng${path}`, "POST"),
      );
      assert.equal(mutation.status, 404);
      assert.equal(mutation.headers.has("location"), false);
    }
  }
  let r = await m.portalMiddleware(
    req("https://unity.coovantaos.com.ng/member"),
  );
  assert.equal(s.paths.at(-1), "/member/login");
  assert.match(r.headers.get("x-middleware-rewrite"), /\/member\/login$/);
  assert.equal(r.cookies.get("refreshed").domain, ".coovantaos.com.ng");
  s.deny = true;
  r = await m.portalMiddleware(
    req("http://localhost:44787/member/wallet", "GET", {
      host: "unity.coovantaos.com.ng",
    }),
  );
  assert.equal(
    r.headers.get("location"),
    "https://unity.coovantaos.com.ng/member?expired=1",
  );
  s.deny = false;
  s.pending = true;
  r = await m.portalMiddleware(req("https://unity.coovantaos.com.ng/member"));
  assert.equal(r.status, 404);
  s.pending = false;
  r = await m.portalMiddleware(
    req("https://" + process.env.SUPER_ADMIN_HOST + "/login"),
  );
  assert.equal(s.paths.at(-1), "/auth/super_admin/login");
  assert.equal(r.headers.get("X-Robots-Tag"), "noindex, nofollow, noarchive");
  r = await m.portalMiddleware(
    req(
      "https://console-11111111111111111111111111111111.coovantaos.com.ng/login",
    ),
  );
  assert.equal(r.status, 404);
  delete globalThis.__portalMiddleware;
  delete process.env.SUPER_ADMIN_HOST;
});
test("unavailable portal documents give safe recovery choices before session handling", async () => {
  const m = await bundle(
    "export * from './lib/portal-middleware';export {NextRequest} from 'next/server'",
    {
      "@/lib/tenant-host": `export class TenantHostError extends Error{constructor(m,status=404){super(m);this.status=status}}
        export const requiresTenantHost=()=>true, platformHostAllowed=()=>false;
        export async function resolveHostTenant(host){
          if(host.startsWith("down.")) throw Error("private database detail");
          throw new TenantHostError("Unavailable")
        }`,
      "@/lib/supabase/proxy": `export async function updateSession(){throw Error('must not access sessions')}`,
    },
  );
  const get = (path, init) =>
    m.portalMiddleware(new m.NextRequest("https://" + path, init));
  const url = "kbt.coovantaos.com.ng/business?token=secret";
  const missing = await get(url);
  assert.equal(missing.status, 404);
  assert.match(missing.headers.get("content-type"), /text\/html/);
  assert.match(missing.headers.get("cache-control"), /no-store/);
  assert.match(missing.headers.get("x-robots-tag"), /noindex/);
  assert.equal(missing.headers.has("set-cookie"), false);
  const html = await missing.text();
  for (const path of ["find-cooperative", "auth/register-org", "contact"])
    assert.ok(html.includes('href="https://coovantaos.com.ng/' + path + '"'));
  assert.doesNotMatch(html, /secret|kbt|<form|<script/);
  assert.equal(await (await get("ab.coovantaos.com.ng/")).text(), html);
  assert.equal(await (await get(url, { method: "HEAD" })).text(), "");
  const down = await get("down.coovantaos.com.ng/");
  assert.equal(down.status, 503);
  assert.equal(down.headers.get("retry-after"), "60");
  const outage = await down.text();
  assert.match(outage, /Try again/);
  assert.doesNotMatch(outage, /database detail|Register a cooperative/);
  for (const [path, init] of [
    ["kbt.coovantaos.com.ng/api/member/profile", {}],
    [url, { method: "POST" }],
    [url, { headers: { accept: "application/json" } }],
    [url, { headers: { rsc: "1" } }],
    ["www.kabyte.coovantaos.com.ng/api/test", {}],
    ["www.kabyte.coovantaos.com.ng/login", { method: "POST" }],
    ["www.console-test.coovantaos.com.ng/", {}],
    ["www.unity.coovantaos.com.ng//other.example", {}],
  ]) {
    const response = await get(path, init);
    assert.equal(response.status, 404);
    assert.equal(response.headers.has("location"), false);
    assert.doesNotMatch(await response.text(), /<html/);
  }
  for (const [from, to] of [
    [
      "www.kabytetech.coovantaos.com.ng/auth/register-org",
      "coovantaos.com.ng/auth/register-org",
    ],
    ["www.kabyte.coovantaos.com.ng/", "kabyte.coovantaos.com.ng/"],
    ["www.unity.coovantaos.com.ng/member", "unity.coovantaos.com.ng/member"],
    [
      "www.unity.coovantaos.com.ng//other.example/login",
      "coovantaos.com.ng/find-cooperative",
    ],
  ]) {
    const response = await get(from + "?token=secret");
    assert.equal(response.status, 302, from);
    assert.equal(response.headers.get("location"), "https://" + to + "#");
    assert.equal(response.headers.get("referrer-policy"), "no-referrer");
  }
});
test("SSR and browser navigation resolve the same tenant routes and keep public-home links on the public website", async () => {
  const m = await bundle(
    `import React from 'react';import {renderToStaticMarkup} from 'react-dom/server';import {PortalHostProvider,useApplicationPathname} from './components/auth/portal-host';import PortalLink from './components/shared/portal-link';import NavigationLink from './components/shared/navigation-link';function View(){return <section data-path={useApplicationPathname()}><NavigationLink href='/auth/cooperative/wallet'>Wallet</NavigationLink><PortalLink href='/'>Home</PortalLink></section>}export function render(){return renderToStaticMarkup(<PortalHostProvider host='unity.coovantaos.com.ng'><View/></PortalHostProvider>)}`,
    {
      "next/navigation": `export const usePathname=()=>globalThis.__portalPath`,
      "next/link": `import React from 'react';export const useLinkStatus=()=>({pending:false});export default function Link({href,children,...props}){return React.createElement('a',{href,...props},children)}`,
    },
  );
  globalThis.__portalPath = "/auth/cooperative/wallet";
  const server = m.render();
  globalThis.__portalPath = "/wallet";
  assert.equal(m.render(), server);
  assert.match(server, /href="\/wallet"/);
  assert.match(server, /href="https:\/\/www.coovantaos.com.ng"/);
  delete globalThis.__portalPath;
});

test("administrative access requires the WireGuard exit before login and on later requests", async () => {
  const prior = { ...process.env };
  const host = "console-0123456789abcdef0123456789abcdef.coovantaos.com.ng";
  const gateway = "203.0.113.42";
  const client = "198.51.100.12";
  const state = (globalThis.__networkGate = { calls: 0, headers: {} });
  try {
    process.env.VERCEL = "1";
    process.env.VERCEL_ENV = "production";
    process.env.SUPER_ADMIN_HOST = host;
    process.env.ADMIN_WIREGUARD_IPS = gateway;
    const m = await bundle(
      `export * from "./lib/portal-middleware";
       export * from "./lib/tenant-host";
       export * from "./lib/platform-access";
       export {NextRequest} from "next/server";`,
      {
        react: "export const cache=f=>f",
        "next/headers":
          "export const headers=async()=>new Headers(globalThis.__networkGate.headers)",
        "@/lib/portal-session":
          "export const portalSession=async()=>({payload:{userId:'owner'}})",
        "@/lib/supabase/server": `export function createAdminClient(){
          const q={select:()=>q,eq:()=>q,maybeSingle:async()=>({data:{id:"unity",status:"active"}})};
          return {from:()=>q}
        }`,
        "@/lib/supabase/proxy": `import {NextResponse} from 'next/server';
          export async function updateSession(){globalThis.__networkGate.calls++;return NextResponse.next()}`,
      },
    );
    const req = (path, ip, origin = host) =>
      new m.NextRequest(`https://${origin}${path}`, {
        method: path.startsWith("/api/") ? "POST" : "GET",
        headers: {
          host: origin,
          ...(ip && { "x-vercel-forwarded-for": ip }),
          "x-forwarded-for": gateway,
          "x-real-ip": gateway,
          "cf-connecting-ip": gateway,
          cookie: "super_admin_session=fixture",
        },
      });
    for (const path of [
      "/",
      "/login",
      "/auth/super_admin/login",
      "/settings",
      "/api/super_admin/login",
      "/api/super_admin/verify-mfa",
      "/api/admin/create-cooperative",
      "/api/auth/resolve-role",
      "/api/super_admin/organizations/test/documents/certificate",
    ]) {
      for (const ip of [
        null,
        client,
        client + ", " + gateway,
        gateway + ", " + client,
      ]) {
        const blocked = await m.portalMiddleware(req(path, ip));
        assert.equal(blocked.status, 404);
        assert.match(blocked.headers.get("cache-control"), /no-store/);
        assert.equal(blocked.headers.has("location"), false);
        assert.equal(blocked.headers.has("set-cookie"), false);
      }
    }
    assert.equal(state.calls, 0);
    const allowed = await m.portalMiddleware(req("/login", gateway));
    assert.match(
      allowed.headers.get("x-middleware-rewrite"),
      /auth\/super_admin\/login/,
    );
    assert.equal(state.calls, 1);
    await m.requirePlatformHost(req("/api/super_admin/login", gateway));
    await assert.rejects(
      m.requirePlatformHost(req("/api/super_admin/login", client)),
    );
    await assert.rejects(
      m.requirePlatformHost(req("/login", gateway, "localhost:3000")),
    );
    assert.equal(
      (
        await m.portalMiddleware(
          req("/api/admin/staff", gateway, "www.coovantaos.com.ng"),
        )
      ).status,
      404,
    );
    for (const [origin, path] of [
      ["www.coovantaos.com.ng", "/auth/register-org"],
      ["unity.coovantaos.com.ng", "/login"],
      ["unity.coovantaos.com.ng", "/member"],
      ["unity.coovantaos.com.ng", "/staff"],
    ])
      assert.equal(
        (await m.portalMiddleware(req(path, client, origin))).status,
        200,
      );

    const session = {
      auth: {
        mfa: {
          getAuthenticatorAssuranceLevel: async () => ({
            data: { currentLevel: "aal2" },
          }),
        },
      },
    };
    const q = {
      select: () => q,
      eq: () => q,
      maybeSingle: async () => ({ data: { full_name: "Owner" } }),
    };
    const verify = () =>
      m.verifiedPlatformActor(
        session,
        { from: () => q },
        { id: "owner", email_confirmed_at: "today" },
      );
    state.headers = req("/", gateway).headers;
    assert.equal((await verify()).userId, "owner");
    state.headers = req("/", client).headers;
    assert.equal(await verify(), null);
    for (const value of [
      "",
      "*",
      "0.0.0.0/0",
      gateway + ",",
      gateway + ",bad",
    ]) {
      process.env.ADMIN_WIREGUARD_IPS = value;
      await assert.rejects(m.requirePlatformHost(req("/login", gateway)));
    }
    process.env.ADMIN_WIREGUARD_IPS = gateway + ", 2001:db8::1";
    await m.requirePlatformHost(req("/login", "2001:db8:0::1"));
    delete process.env.VERCEL;
    await assert.rejects(m.requirePlatformHost(req("/login", gateway)));
  } finally {
    for (const key of [
      "SUPER_ADMIN_HOST",
      "VERCEL",
      "VERCEL_ENV",
      "ADMIN_WIREGUARD_IPS",
    ]) {
      if (prior[key] === undefined) delete process.env[key];
      else process.env[key] = prior[key];
    }
    delete globalThis.__networkGate;
  }
});

test("Cloudflare Worker and origin both enforce the administrative boundary", async () => {
  const { default: worker } = await import("../cloudflare/admin-worker.mjs");
  const { SignJWT, generateKeyPair, exportJWK } = await import("jose");
  const { randomBytes } = await import("node:crypto");
  const original = globalThis.fetch;
  const env = { ...process.env };
  const issuer = "https://coovantaos.cloudflareaccess.com";
  const aud =
    "0d8b6534b6fbcac2f94d54ddfe9c968ea015e8438e7672310b0ac4aa837f9878";
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const sign = (audience = aud, exp = "5m", iss = issuer, type = "app") =>
    new SignJWT({ type, email: "test@example.org" })
      .setSubject("owner")
      .setIssuedAt()
      .setProtectedHeader({ alg: "RS256", kid: "test" })
      .setIssuer(iss)
      .setAudience(audience)
      .setExpirationTime(exp)
      .sign(privateKey);
  const key = randomBytes(32).toString("hex");
  try {
    process.env.ADMIN_PROXY_KEY = key;
    process.env.VERCEL_ENV = "production";
    process.env.ADMIN_ACCESS_MODE = "required";
    process.env.SUPER_ADMIN_HOST =
      "console-0123456789abcdef0123456789abcdef.coovantaos.com.ng";
    const m = await bundle(
      `export * from './lib/portal-middleware';
    export * from './lib/tenant-host'; export * from './lib/admin-gateway';
    export * from './lib/portal-domains';export {NextRequest} from "next/server";`,
      {
        react: "export const cache=f=>f",
        "next/headers": "export const headers=async()=>new Headers()",
        "@/lib/supabase/server": "export function createAdminClient(){}",
        "@/lib/supabase/proxy": `import {NextResponse} from 'next/server';export const updateSession=async()=>NextResponse.next()`,
      },
    );
    const site = "https://" + m.ADMIN_WORKER;
    const origin = "https://" + m.ADMIN_INGRESS;
    const jwt = await sign();
    let incoming;
    globalThis.fetch = async (url, init) => {
      if (String(url) === issuer + "/cdn-cgi/access/certs")
        return Response.json({
          keys: [
            { ...(await exportJWK(publicKey)), kid: "test", alg: "RS256" },
          ],
        });
      assert.equal(new URL(url).origin, origin);
      init.headers.set("host", m.ADMIN_INGRESS);
      incoming = new m.NextRequest(url, init);
      return m.portalMiddleware(incoming);
    };
    const send = (token = jwt, secret = key, method = "GET", source = site) =>
      worker.fetch(
        new Request(
          site + (method === "GET" ? "/login" : "/api/super_admin/login"),
          {
            method,
            headers: {
              "cf-access-jwt-assertion": token,
              origin: source,
              cookie: "CF_Authorization=secret; example=ok",
              "x-coovanta-proof": "client-input",
              "x-forwarded-host": "outside.test",
            },
          },
        ),
        { ADMIN_PROXY_KEY: secret },
      );
    assert.equal((await send()).status, 200);
    assert.equal(incoming.headers.get("cookie"), "example=ok");
    assert.equal(incoming.headers.get("x-forwarded-host"), null);
    assert.equal(incoming.headers.get("origin"), origin);
    await m.requirePlatformHost(incoming);
    assert.equal(
      m.supabaseCookieOptions(m.ADMIN_WORKER).name,
      m.supabaseCookieOptions(m.ADMIN_INGRESS).name,
    );
    assert.equal(m.sharedCookieOptions(m.ADMIN_INGRESS).domain, undefined);
    assert.equal(
      (
        await m.portalMiddleware(
          new m.NextRequest(origin + "/settings", {
            headers: incoming.headers,
          }),
        )
      ).status,
      404,
    );
    assert.equal(
      (await send(jwt, key, "POST", "https://evil.test")).status,
      404,
    );
    assert.equal((await send(jwt, key, "POST")).status, 200);
    assert.equal((await send(jwt, "f".repeat(64))).status, 404);
    for (const token of [
      "",
      "bad",
      await sign("other"),
      await sign(aud, 5),
      await sign(aud, "5m", "https://other.example"),
      await sign(aud, "5m", issuer, "service"),
    ])
      assert.equal((await send(token)).status, 404);
    for (const host of [m.ADMIN_INGRESS, process.env.SUPER_ADMIN_HOST]) {
      const direct = new m.NextRequest("https://" + host + "/login", {
        headers: {
          host,
          "cf-access-jwt-assertion": jwt,
          "x-coovanta-assertion": jwt,
        },
      });
      assert.equal((await m.portalMiddleware(direct)).status, 404);
      await assert.rejects(m.requirePlatformHost(direct));
    }
    const publicRequest = new m.NextRequest(
      "https://www.coovantaos.com.ng/auth/register-org",
      { headers: { host: "www.coovantaos.com.ng" } },
    );
    assert.equal((await m.portalMiddleware(publicRequest)).status, 200);
    delete process.env.ADMIN_PROXY_KEY;
    assert.equal((await send()).status, 404);
  } finally {
    globalThis.fetch = original;
    for (const k of [
      "ADMIN_PROXY_KEY",
      "VERCEL_ENV",
      "ADMIN_ACCESS_MODE",
      "SUPER_ADMIN_HOST",
    ])
      if (env[k] === undefined) delete process.env[k];
      else process.env[k] = env[k];
  }
});

test("administrative sign-out deletes the exact host-only cookie written through the Worker", async () => {
  const m = await bundle(
    "export * from './lib/auth-cookie-options'",
    {
      "next/headers": `import {ADMIN_INGRESS} from './lib/admin-gateway';
        export const headers=async()=>new Headers({host:ADMIN_INGRESS})`,
    },
  );
  const saved = new Map();
  const jar = {
    set(name, value, options) {
      assert.equal(options.domain, undefined);
      assert.equal(options.path, "/");
      assert.equal(options.secure, true);
      saved.set(name, { value });
    },
    get: (name) => saved.get(name),
    delete: (name) => saved.delete(name),
  };
  const name = "super_admin_session";
  await m.writeAuthCookie(jar, name, "test");
  assert.equal((await m.readAuthCookie(jar, name)).value, "test");
  await m.clearAuthCookie(jar, name);
  assert.equal(await m.readAuthCookie(jar, name), undefined);
  assert.equal(saved.size, 0);
});
