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
test("portal URLs keep queries, map clean routes to existing authorization paths, and retain local/preview routing", async () => {
  const m = await bundle("export * from './lib/portal-domains'");
  const cases = [
    ["member.trustcoopapp.com", "/login", "/member/login"],
    ["member.trustcoopapp.com", "/", "/member/dashboard"],
    [
      "member.trustcoopapp.com",
      "/services/loan/apply",
      "/member/services/loan/apply",
    ],
    ["cooperative.trustcoopapp.com", "/", "/auth/cooperative"],
    [
      "cooperative.trustcoopapp.com",
      "/settings/payments",
      "/auth/cooperative/settings/payments",
    ],
    ["cooperative.trustcoopapp.com", "/login", "/auth/login"],
    ["cooperative.trustcoopapp.com", "/register", "/auth/register-org"],
    ["cooperative.trustcoopapp.com", "/mfa", "/auth/mfa"],
    ["admin.trustcoopapp.com", "/", "/auth/super_admin"],
    ["admin.trustcoopapp.com", "/login", "/auth/super_admin/login"],
    [
      "admin.trustcoopapp.com",
      "/organizations/id",
      "/auth/super_admin/organizations/id",
    ],
  ];
  for (const [host, path, expected] of cases)
    assert.equal(m.applicationPathname(host, path), expected);
  assert.equal(
    m.portalHref(
      "/member/signup?reg_id=REG001",
      "https://www.trustcoopapp.com",
    ),
    "https://member.trustcoopapp.com/signup?reg_id=REG001",
  );
  assert.equal(
    m.portalHref(
      "/auth/cooperative/subscription?reference=TCPLAN-123&trxref=123",
      "https://trustcoopapp.com",
    ),
    "https://cooperative.trustcoopapp.com/subscription?reference=TCPLAN-123&trxref=123",
  );
  assert.equal(
    m.portalHref("/auth/super_admin", "https://admin.trustcoopapp.com"),
    "/",
  );
  assert.equal(
    m.portalHref("/member/forgot-password", "https://member.trustcoopapp.com"),
    "/forgot-password",
  );
  for (const host of [
    "localhost:44787",
    "127.0.0.1:44787",
    "branch.vercel.app",
    "member.trustcoopapp.com.evil.test",
    "evil.trustcoopapp.com",
    "admin.trustcoopapp.com:8443",
  ]) {
    assert.equal(
      m.domainRouting(new URL("https://" + host + "/auth/cooperative"), host),
      null,
    );
    assert.deepEqual(m.sharedCookieOptions(host), {});
  }
  for (const path of [
    "/api/member/wallet/deposit",
    "/api/cooperative/paystack/webhook",
    "/api/cron/process-savings",
    "/_next/static/chunk.js",
    "/icon.png",
    "/auth/confirm",
  ])
    assert.equal(
      m.domainRouting(
        new URL("https://member.trustcoopapp.com" + path),
        "member.trustcoopapp.com",
      ),
      null,
    );
  assert.equal(
    m.portalHref(
      "https://evil.test/member/login",
      "https://member.trustcoopapp.com",
    ),
    "https://evil.test/member/login",
  );
});
test("shared cookie namespace spans only trusted hosts; legacy host-only grants are ignored and logout expires the parent-domain grant", async () => {
  const s = { host: "member.trustcoopapp.com", values: new Map(), writes: [] };
  globalThis.__portalCookies = s;
  const m = await bundle(
    "export * from './lib/auth-cookie-options';export {scopedCookieName,supabaseCookieOptions} from './lib/portal-domains'",
    {
      "next/headers": `export const headers=async()=>new Headers({host:globalThis.__portalCookies.host,'x-forwarded-host':'admin.trustcoopapp.com'})`,
    },
  );
  const jar = {
    get: (n) => (s.values.has(n) ? { value: s.values.get(n) } : undefined),
    set: (...args) => {
      s.writes.push(args);
      s.values.set(args[0], args[1]);
    },
    delete: (n) => s.values.delete(n),
  };
  s.values.set("member_session", "old-host-cookie");
  assert.equal(await m.readAuthCookie(jar, "member_session"), undefined);
  await m.writeAuthCookie(jar, "member_session", "signed", {
    httpOnly: true,
    maxAge: 43200,
    sameSite: "lax",
  });
  assert.equal(s.writes[0][0], "member_session_shared");
  assert.equal(s.writes[0][2].domain, ".trustcoopapp.com");
  assert.equal(s.writes[0][2].secure, true);
  assert.equal(s.writes[0][2].maxAge, 43200);
  for (const host of [
    "www.trustcoopapp.com",
    "cooperative.trustcoopapp.com",
    "admin.trustcoopapp.com",
  ]) {
    s.host = host;
    assert.equal(
      (await m.readAuthCookie(jar, "member_session")).value,
      "signed",
    );
    assert.equal(m.supabaseCookieOptions(host).name, "trustcoop-shared-auth");
  }
  await m.clearAuthCookie(jar, "member_session");
  assert.equal(s.writes.at(-1)[0], "member_session_shared");
  assert.equal(s.writes.at(-1)[2].maxAge, 0);
  assert.equal(s.writes.at(-1)[2].domain, ".trustcoopapp.com");
  s.host = "localhost:44787";
  assert.equal(m.scopedCookieName("member_session", s.host), "member_session");
  await m.writeAuthCookie(jar, "member_session", "local", { maxAge: 43200 });
  assert.equal(s.writes.at(-1)[2].domain, undefined);
  assert.equal((await m.readAuthCookie(jar, "member_session")).value, "local");
  s.host = "evil.trustcoopapp.com";
  assert.deepEqual(await m.authCookieOptions(), {});
  delete globalThis.__portalCookies;
});
test("middleware authorizes the internal portal path before rewrite, preserves refresh cookies, and canonicalizes login and billing redirects", async () => {
  const s = { paths: [], deny: false };
  globalThis.__portalMiddleware = s;
  const m = await bundle(
    "export * from './lib/portal-middleware';export {NextRequest,NextResponse} from 'next/server'",
    {
      "@/lib/supabase/proxy": `import {NextResponse} from 'next/server';export async function updateSession(r){globalThis.__portalMiddleware.paths.push(r.nextUrl.pathname);if(globalThis.__portalMiddleware.deny)return NextResponse.redirect(new URL('/member/login?expired=1',r.url));const response=NextResponse.next({request:r});response.headers.set('Cache-Control','private, no-store');response.cookies.set('refreshed','token',{domain:'.trustcoopapp.com',httpOnly:true,path:'/'});return response}`,
    },
  );
  const req = (url, method = "GET") => new m.NextRequest(url, { method });
  let r = await m.portalMiddleware(
    req("https://member.trustcoopapp.com/wallet?reference=receipt"),
  );
  assert.equal(s.paths.at(-1), "/member/wallet");
  assert.match(
    r.headers.get("x-middleware-rewrite"),
    /\/member\/wallet\?reference=receipt$/,
  );
  assert.equal(r.cookies.get("refreshed").domain, ".trustcoopapp.com");
  assert.equal(r.headers.get("Cache-Control"), "private, no-store");
  s.deny = true;
  r = await m.portalMiddleware(req("https://member.trustcoopapp.com/savings"));
  assert.equal(
    r.headers.get("location"),
    "https://member.trustcoopapp.com/login?expired=1",
  );
  assert.equal(r.headers.has("x-middleware-rewrite"), false);
  const before = s.paths.length;
  r = await m.portalMiddleware(
    req(
      "https://www.trustcoopapp.com/auth/cooperative/subscription?reference=TCPLAN-1",
    ),
  );
  assert.equal(r.status, 307);
  assert.equal(
    r.headers.get("location"),
    "https://cooperative.trustcoopapp.com/subscription?reference=TCPLAN-1",
  );
  assert.equal(s.paths.length, before);
  s.deny = false;
  r = await m.portalMiddleware(
    req(
      "https://cooperative.trustcoopapp.com/api/cooperative/subscription/verify-payment",
      "POST",
    ),
  );
  assert.equal(r.headers.has("location"), false);
  assert.equal(s.paths.at(-1), "/api/cooperative/subscription/verify-payment");
  assert.equal(r.headers.has("x-middleware-rewrite"), false);
  s.deny = true;
  const bound = new m.NextRequest("http://localhost:44787/wallet", {
    headers: { host: "member.trustcoopapp.com" },
  });
  r = await m.portalMiddleware(bound);
  assert.equal(
    r.headers.get("location"),
    "https://member.trustcoopapp.com/login?expired=1",
  );
  s.deny = false;
  await m.portalMiddleware(req("http://localhost:44787/member/wallet"));
  assert.equal(s.paths.at(-1), "/member/wallet");
  delete globalThis.__portalMiddleware;
});
test("logical client route is identical for SSR internal paths and browser clean paths", async () => {
  const m = await bundle(
    "export {applicationPathname} from './lib/portal-domains'",
  );
  for (const [host, clean, internal] of [
    ["member.trustcoopapp.com", "/wallet", "/member/wallet"],
    ["cooperative.trustcoopapp.com", "/settings", "/auth/cooperative/settings"],
    ["admin.trustcoopapp.com", "/", "/auth/super_admin"],
  ])
    assert.equal(
      m.applicationPathname(host, clean),
      m.applicationPathname(host, internal),
    );
});
test("portal context renders matching logical navigation on the server and browser, with clean links and a public-home escape", async () => {
  const m = await bundle(
    `import React from 'react';import {renderToStaticMarkup} from 'react-dom/server';import {PortalHostProvider,useApplicationPathname} from './components/auth/portal-host';import PortalLink from './components/shared/portal-link';import NavigationLink from './components/shared/navigation-link';function View(){const path=useApplicationPathname();return <section data-path={path}><NavigationLink href='/member/wallet'>Wallet</NavigationLink><PortalLink href='/'>Home</PortalLink></section>}export function render(){return renderToStaticMarkup(<PortalHostProvider host='member.trustcoopapp.com'><View/></PortalHostProvider>)}`,
    {
      "next/navigation": `export const usePathname=()=>globalThis.__portalPath`,
      "next/link": `import React from 'react';export const useLinkStatus=()=>({pending:false});export default function Link({href,children,...props}){return React.createElement('a',{href,...props},children)}`,
    },
  );
  globalThis.__portalPath = "/member/wallet";
  const ssr = m.render();
  globalThis.__portalPath = "/wallet";
  const client = m.render();
  assert.equal(ssr, client);
  assert.match(ssr, /data-path="\/member\/wallet"/);
  assert.match(ssr, /href="\/wallet"/);
  assert.match(ssr, /href="https:\/\/www.trustcoopapp.com"/);
  delete globalThis.__portalPath;
});
