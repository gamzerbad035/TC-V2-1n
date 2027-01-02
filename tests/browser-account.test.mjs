import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { writeFileSync, unlinkSync } from "node:fs";
import { pathToFileURL } from "node:url";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
const root = new URL("../", import.meta.url).pathname;
async function bundle(entry, mocks = {}) {
  // Host isolation is covered by tenant-portals.test; these tests keep their localhost context.
  mocks = {"@/lib/tenant-host": `export const normalizedAdminHost=()=>'';export const currentHost=async()=>'';export const requiresTenantHost=()=>false;export const platformHostAllowed=()=>true;export const requestTenant=async()=>null;export const tenantMatchesOrganization=async()=>true;export const browserAccountHref=async(id,portal)=>portal==='member'?'/member/dashboard':portal==='staff'?'/staff/dashboard':'/auth/cooperative';export const requirePlatformHost=async()=>{};export const resolveHostTenant=async()=>null;export class TenantHostError extends Error{}`, ...mocks};
  const r = await build({
    stdin: { contents: entry, resolveDir: root, loader: "ts" },
    bundle: true,
    write: false,
    platform: "node",
    format: "esm",
    banner: {
      js: 'import {createRequire} from "node:module"; const require=createRequire(import.meta.url);',
    },
    tsconfig: root + "tsconfig.json",
    jsx: "automatic",
    external: ["react", "react-dom/server", "react/jsx-runtime"],
    plugins: [
      {
        name: "staff-mocks",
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
  const file =
    root +
    "node_modules/.cache-browser-" +
    Math.random().toString(36).slice(2) +
    ".mjs";
  writeFileSync(file, r.outputFiles[0].text);
  try {
    return await import(pathToFileURL(file).href);
  } finally {
    unlinkSync(file);
  }
}

test("one browser account blocks every second login; unfinished MFA only resumes the same identity", async () => {
  const p = await bundle("export * from './lib/browser-account-policy'");
  for (const portal of ["platform", "cooperative", "staff", "member"]) {
    const a = {
      portal,
      ready: true,
      email: "one@example.com",
      cooperativeId: "COOP-A",
    };
    for (const target of ["platform", "cooperative", "staff", "member"])
      assert.equal(
        p.mayContinueSignIn(a, target, {
          email: a.email,
          cooperativeId: a.cooperativeId,
        }),
        false,
      );
  }
  const platform = {
    portal: "platform",
    ready: false,
    email: "one@example.com",
  };
  assert.equal(
    p.mayContinueSignIn(platform, "platform", { email: " ONE@example.com " }),
    true,
  );
  assert.equal(
    p.mayContinueSignIn(platform, "platform", { email: "two@example.com" }),
    false,
  );
  assert.equal(
    p.mayContinueSignIn(platform, "member", { email: "one@example.com" }),
    false,
  );
  const coop = { portal: "cooperative", ready: false, cooperativeId: "COOP-A" };
  assert.equal(
    p.mayContinueSignIn(coop, "cooperative", { cooperativeId: "coop-a" }),
    true,
  );
  assert.equal(
    p.mayContinueSignIn(coop, "cooperative", { cooperativeId: "COOP-B" }),
    false,
  );
  assert.equal(p.mayContinueSignIn(coop, "cooperative", null), false);
  assert.equal(
    p.mayContinueSignIn(
      { portal: "staff", ready: false, email: "one@example.com" },
      "staff",
      { email: "one@example.com" },
    ),
    true,
  );
});
const accountMocks = {
  "@/lib/portal-session": `export const portalSession=async()=>({payload:{userId:globalThis.__account.user?.id}})`,
  react: `export const cache=f=>f`,
  "next/headers": `export async function headers(){return new Headers()} export const cookies=async()=>({get:n=>globalThis.__account.cookies.has(n)?{value:'signed'}:undefined})`,
  "@/lib/member-auth": `export const getMemberSession=async()=>{const s=globalThis.__account;if(s.memberError)throw Error('unavailable');return s.member}`,
  "@/lib/staff-auth": `export const getStaffSession=async()=>globalThis.__account.staff`,
  "@/lib/cooperative-access": `export const cooperativeLoginScope=async()=>globalThis.__account.scope;export const cooperativeMfaSatisfied=async()=>globalThis.__account.aal==='aal2'`,
  "@/lib/supabase/server": `export async function createClient(){const s=globalThis.__account;return {auth:{getUser:async()=>({data:{user:s.user},error:s.error}),mfa:{getAuthenticatorAssuranceLevel:async()=>({data:{currentLevel:s.aal},error:null})}}}};export function createAdminClient(){return {from(table){const s=globalThis.__account;const filters=[];const q={select:()=>q,eq:(k,v)=>{filters.push([k,v]);return q},limit:()=>q,maybeSingle:async()=>({data:(s.tables[table]||[]).find(r=>filters.every(([k,v])=>r[k]===v)),error:s.dbError}),then:resolve=>resolve({data:(s.tables[table]||[]).filter(r=>filters.every(([k,v])=>r[k]===v)),error:s.dbError})};return q}}}`,
};
test("browser account validates real portal grants, keeps pending MFA separate, and rejects lookup outages", async () => {
  const a = {
    cookies: new Set(),
    member: null,
    staff: null,
    user: null,
    scope: null,
    aal: "aal1",
    tables: {},
    dbError: null,
  };
  globalThis.__account = a;
  const { getBrowserAccount } = await bundle(
    "export * from './lib/browser-account'",
    accountMocks,
  );
  assert.equal(await getBrowserAccount(), null);
  a.cookies.add("member_session");
  a.member = { requirePasswordChange: false };
  assert.equal((await getBrowserAccount()).href, "/member/dashboard");
  a.member.requirePasswordChange = true;
  assert.equal((await getBrowserAccount()).href, "/member/change-password");
  a.memberError = true;
  await assert.rejects(getBrowserAccount(), /unavailable/);
  a.memberError = false;
  a.member = null;
  a.user = {
    id: "u",
    email: "one@example.com",
    email_confirmed_at: "2026-01-01",
  };
  a.tables.super_admins = [{ id: "p", user_id: "u", status: "active" }];
  assert.equal((await getBrowserAccount()).ready, false);
  a.aal = "aal2";
  assert.equal((await getBrowserAccount()).label, "administrative");
  assert.equal((await getBrowserAccount()).href, "/auth/super_admin");
  a.tables.super_admins = [];
  a.scope = "org";
  a.tables.organization_admins = [
    { id: "o", user_id: "u", organization_id: "org", status: "active" },
  ];
  a.tables.organizations = [
    { id: "org", cooperative_id: "COOP-A", status: "active" },
  ];
  assert.equal((await getBrowserAccount()).href, "/auth/cooperative");
  a.aal = "aal1";
  assert.equal((await getBrowserAccount()).href, "/auth/mfa");
  a.cookies.add("staff_session");
  a.staff = {};
  assert.equal((await getBrowserAccount()).href, "/staff/dashboard");
  a.staff = null;
  a.dbError = { code: "unavailable" };
  await assert.rejects(getBrowserAccount(), /could not be verified/);
});
const nextMock = `export class NextResponse extends Response {constructor(body,opts){super(body,opts);const m=new Map();this.cookies={set:(...a)=>{const c=typeof a[0]==='object'?a[0]:{name:a[0],value:a[1]};m.set(c.name,c)},getAll:()=>[...m.values()]}}static next(){return new NextResponse(null,{status:200})}static redirect(url){return new NextResponse(null,{status:307,headers:{location:String(url)}})}static json(body,opts){return new NextResponse(JSON.stringify(body),opts)}}`;
test("HTTP middleware refuses login/registration overwrites and cross-portal access while allowing the current MFA step", async () => {
  const s = {
    account: { portal: "platform", ready: true, href: "/auth/super_admin" },
    error: false,
  };
  globalThis.__browserGuard = s;
  const mocks = {
    "next/server": nextMock,
    "@/lib/browser-account": `export async function getBrowserAccount(){const s=globalThis.__browserGuard;if(s.error)throw Error('outage');return s.account}`,
    "@/lib/member-auth": `export const getMemberSession=async()=>null`,
    "@/lib/staff-auth": `export const getStaffSession=async()=>null`,
    "./server": `export const createAdminClient=()=>({})`,
    "@supabase/ssr": `export function createServerClient(){return {auth:{getUser:async()=>({data:{user:null},error:null})}}}`,
  };
  const { updateSession } = await bundle(
    "export * from './lib/supabase/proxy'",
    mocks,
  );
  const request = (path, body = {}, method = "POST") => {
    const r = new Request("http://localhost:41234" + path, {
      method,
      headers: {
        origin: "http://localhost:41234",
        "content-type": "application/json",
      },
      ...(method === "POST" ? { body: JSON.stringify(body) } : {}),
    });
    r.nextUrl = new URL(r.url);
    r.cookies = { getAll: () => [], set: () => {}, get: () => undefined };
    return r;
  };
  for (const path of [
    "/api/auth/cooperative-login",
    "/api/super_admin/login",
    "/api/staff/login",
    "/api/staff/unified-login",
    "/api/member/login",
    "/api/member/auth/login",
    "/api/cooperative/register",
    "/api/member/auth/register",
    "/api/staff/setup",
  ]) {
    const r = await updateSession(request(path));
    assert.equal(r.status, 409, path);
    assert.equal((await r.json()).code, "ALREADY_SIGNED_IN");
  }
  for (const path of [
    "/auth/cooperative/sms",
    "/member/dashboard",
    "/staff/dashboard",
  ]) {
    const r = await updateSession(request(path, {}, "GET"));
    assert.equal(r.status, 307, path);
    assert.equal(new URL(r.headers.get("location")).pathname, "/account");
  }
  s.account = {
    portal: "platform",
    ready: false,
    email: "one@example.com",
    href: "/auth/super_admin/login",
  };
  assert.equal(
    (
      await updateSession(
        request("/api/super_admin/login", { email: "one@example.com" }),
      )
    ).status,
    200,
  );
  assert.equal(
    (
      await updateSession(
        request("/api/super_admin/login", { email: "other@example.com" }),
      )
    ).status,
    409,
  );
  s.account = null;
  assert.equal(
    (await updateSession(request("/api/member/auth/login"))).status,
    200,
  );
  const contact = "/api/member/auth/contact";
  for (const action of ["email", "confirmEmail", "sms", "confirmSms"]) {
    const signup = request(contact, { purpose: "signup", action });
    assert.equal((await updateSession(signup)).status, 200, action);
    assert.equal((await signup.json()).action, action);
  }
  for (const purpose of ["wallet", "unknown", undefined]) {
    assert.equal((await updateSession(request(contact, { purpose }))).status, 401);
  }
  const foreign = request(contact, { purpose: "signup" });
  foreign.headers.set("origin", "https://other.example");
  assert.equal((await updateSession(foreign)).status, 403);
  s.account = { portal: "member", ready: true, href: "/member/dashboard" };
  assert.equal((await updateSession(request(contact, { purpose: "signup" }))).status, 409);
  s.account = null;
  s.error = true;
  assert.equal(
    (await updateSession(request("/api/member/auth/login"))).status,
    503,
  );
});
test("home navigation renders Account for desktop/mobile and signup for anonymous visitors without a hydration branch", async () => {
  const htmlMocks = {
    "next/link": `import React from 'react';export const useLinkStatus=()=>({pending:false});export default function Link({children,href,...p}){return React.createElement('a',{href},children)}`,
    "@/lib/utils": `export const cn=(...a)=>a.filter(Boolean).join(' ')`,
    "./logo": `import React from 'react';export function Logo(){return React.createElement('span',null,'CoovantaOS')}`,
    "@/components/ui/button": `export function Button({children}){return children}`,
  };
  for (const [path, names] of [
    [
      "@/components/ui/dropdown-menu",
      [
        "DropdownMenu",
        "DropdownMenuContent",
        "DropdownMenuItem",
        "DropdownMenuLabel",
        "DropdownMenuTrigger",
      ],
    ],
    [
      "@/components/ui/sheet",
      [
        "Sheet",
        "SheetClose",
        "SheetContent",
        "SheetDescription",
        "SheetHeader",
        "SheetTitle",
        "SheetTrigger",
      ],
    ],
  ])
    htmlMocks[path] = names
      .map((n) => `export function ${n}({children}){return children}`)
      .join(";");
  const { SiteHeader } = await bundle(
    "export * from './components/landing/site-header'",
    htmlMocks,
  );
  const signed = renderToStaticMarkup(
    React.createElement(SiteHeader, {
      initialAccount: {
        label: "administrative",
        href: "/auth/super_admin",
      },
    }),
  );
  assert.doesNotMatch(
    signed,
    /Get Started|Find your cooperative|href="\/auth\/register-org"/,
  );
  assert.match(signed, /href="\/auth\/super_admin"/);
  assert.ok((signed.match(/>Account</g) || []).length >= 3);
  const guest = renderToStaticMarkup(
    React.createElement(SiteHeader, { initialAccount: null }),
  );
  assert.match(guest, /Get Started/);
  assert.match(guest, /Find your cooperative/);
  assert.match(guest, /href="\/find-cooperative"/);
  assert.doesNotMatch(guest, /href="\/(?:auth\/login|member\/login|staff\/login)"/);
});
test("sign out clears every portal grant after local native revocation, and preserves grants on revocation failure", async () => {
  const s = { names: [], error: null };
  globalThis.__signout = s;
  const { signOutBrowser } = await bundle(
    "export * from './lib/browser-sign-out'",
    {
      "next/headers": `export async function headers(){return new Headers()} export const cookies=async()=>({delete:n=>globalThis.__signout.names.push(n)})`,
      "@/lib/supabase/server": `export const createClient=async()=>({auth:{signOut:async(opts)=>{if(opts.scope!=='local')throw Error('wrong scope');return {error:globalThis.__signout.error}}}})`,
    },
  );
  await signOutBrowser();
  assert.deepEqual(s.names, [
    "member_session",
    "trustcoop_registration",
    "trustcoop_registration_email",
    "staff_session",
    "super_admin_session",
    "cooperative_id_login",
    "user_session",
  ]);
  s.names = [];
  s.error = { name: "Outage" };
  await assert.rejects(signOutBrowser());
  assert.equal(s.names.length, 0);
});

test("SMS page keeps the signed cooperative scope, shows an upgrade prompt, and reports data failures without logging the owner out", async () => {
  const s = {
    actor: { organizationId: "org-a", organization: { name: "A" } },
    plan: "standard_monthly",
    filters: [],
    historyError: null,
  };
  globalThis.__smsPage = s;
  const m = {
    "@/lib/console/server": `export const cooperativeActor=async()=>globalThis.__smsPage.actor`,
    "next/navigation": `export const redirect=url=>{throw Error('REDIRECT '+url)}`,
    "@/lib/supabase/server": `export function createAdminClient(){return {from(table){const s=globalThis.__smsPage;const filters=[];const q={range:()=>q,select:()=>q,eq:(k,v)=>{filters.push([k,v]);s.filters.push([table,k,v]);return q},in:()=>q,order:()=>q,limit:()=>q,maybeSingle:async()=>({data:{id:'org-a',name:'A',status:'active',subscription_status:'active',subscription_end_date:'2099-01-01',subscription_plan:s.plan},error:null}),then:resolve=>resolve({data:[],error:table==='admin_access_events'?s.historyError:null})};return q}}}`,
    "@/components/cooperative/cooperative-nav": `export function CooperativeNav(){return null}`,
    "@/components/cooperative/upgrade-required": `export function UpgradeRequired(){return 'Upgrade to use SMS'}`,
    "@/components/cooperative/sms-manager": `import React from 'react';export function SMSManager(p){return React.createElement('div',{'data-org':p.organizationId,'data-disabled':p.disabled},'SMS composer')}`,
    "@/components/ui/alert": `export const Alert=({children})=>children;export const AlertDescription=Alert`,
  };
  const { default: SMSPage } = await bundle(
    "export {default} from './app/auth/cooperative/sms/page'",
    m,
  );
  for (const plan of ["standard_monthly", "premium_monthly"]) {
    s.plan = plan;
    const html = renderToStaticMarkup(await SMSPage());
    assert.match(html, /SMS composer/);
    assert.match(html, /data-org="org-a"/);
  }
  assert.ok(
    s.filters
      .filter(([table, k]) => k === "organization_id")
      .every(([table, k, v]) => v === "org-a"),
  );
  s.historyError = { code: "unavailable" };
  assert.match(
    renderToStaticMarkup(await SMSPage()),
    /SMS history could not be loaded/,
  );
  s.plan = "basic_monthly";
  assert.match(renderToStaticMarkup(await SMSPage()), /Upgrade to use SMS/);
  s.actor = null;
  await assert.rejects(SMSPage(), /REDIRECT \/auth\/login/);
});

test("login gate renders a recovery screen during session outages without exposing a second login form", async () => {
  globalThis.__recoveryGate = { fail: true, account: null };
  const { LoginSessionGate } = await bundle(
    "export * from './components/auth/login-session-gate'",
    {
      "@/lib/browser-account": `export async function getBrowserAccount(){const s=globalThis.__recoveryGate;if(s.fail)throw Error('Member session verification is temporarily unavailable.');return s.account}`,
      "@/components/auth/existing-account": `export function ExistingAccount(){return 'Already signed in'}`,
      "@/components/auth/session-recovery": `export function SessionRecovery(){return 'Retry connection or sign out'}`,
    },
  );
  const render = async () =>
    renderToStaticMarkup(
      await LoginSessionGate({
        portal: "cooperative",
        children: React.createElement("form", null, "Enter password"),
      }),
    );
  let html = await render();
  assert.match(html, /Retry connection/);
  assert.doesNotMatch(html, /Enter password/);
  globalThis.__recoveryGate.fail = false;
  assert.match(await render(), /Enter password/);
  globalThis.__recoveryGate.account = { portal: "member", ready: true };
  assert.match(await render(), /Already signed in/);
});

test("member relationship fallback preserves tenant, status and revocation checks and fails closed on database or network outages", async () => {
  process.env.JWT_SECRET = "recovery-test-secret-at-least-32-characters";
  const s = {
    cookies: new Map(),
    embeddedError: "PGRST200",
    error: null,
    fetchError: false,
    queries: [],
    member: {
      status: "active",
      organization_id: "org-a",
      auth_version: 0,
      email_verified: true,
      password_changed: true,
      temporary_password: null,
    },
    organization: { status: "active" },
  };
  globalThis.__memberRecovery = s;
  const auth = await bundle("export * from './lib/member-auth'", {
    "next/headers": `export async function headers(){return new Headers()} export const cookies=async()=>({get:n=>globalThis.__memberRecovery.cookies.has(n)?{value:globalThis.__memberRecovery.cookies.get(n)}:undefined,set:(n,v)=>globalThis.__memberRecovery.cookies.set(n,v),delete:n=>globalThis.__memberRecovery.cookies.delete(n)})`,
    "@/lib/supabase/server": `export function createAdminClient(){return {from(table){const s=globalThis.__memberRecovery;let columns='';const q={select:c=>{columns=c;return q},eq:(k,v)=>{s.queries.push([table,k,v]);return q},maybeSingle:async()=>{if(s.fetchError)throw Error('network');if(s.error)return {data:null,error:{code:s.error}};if(table==='members'&&columns.includes('organizations(')&&s.embeddedError)return {data:null,error:{code:s.embeddedError}};return {data:table==='members'?{...s.member,...(columns.includes('organizations(')?{organizations:s.organization}:{})}:s.organization,error:null}}};return q}}}`,
  });
  await auth.createMemberSession({
    memberId: "member-a",
    organizationId: "org-a",
    authVersion: 0,
    email: "a@example.invalid",
    fullName: "Member A",
    status: "active",
  });
  assert.equal((await auth.getMemberSession(true)).memberId, "member-a");
  assert.ok(
    s.queries.some(
      ([table, k, v]) =>
        table === "organizations" && k === "id" && v === "org-a",
    ),
  );
  s.member.organization_id = "org-b";
  assert.equal(await auth.getMemberSession(true), null);
  s.member.organization_id = "org-a";
  for (const change of [
    { status: "suspended" },
    { auth_version: 1 },
    { email_verified: false },
  ]) {
    const old = { ...s.member };
    Object.assign(s.member, change);
    assert.equal(await auth.getMemberSession(true), null);
    s.member = old;
  }
  s.organization.status = "suspended";
  assert.equal(await auth.getMemberSession(true), null);
  s.organization.status = "active";
  s.error = "PGRST000";
  await assert.rejects(auth.getMemberSession(true), /temporarily unavailable/);
  assert.equal(await auth.getMemberSession(), null);
  s.error = null;
  s.fetchError = true;
  await assert.rejects(auth.getMemberSession(true), /temporarily unavailable/);
  s.fetchError = false;
  s.error = "22P02";
  assert.equal(await auth.getMemberSession(true), null);
  s.error = null;
  await auth.createMemberSession({ organizationId: "org-a", authVersion: 0 });
  s.queries = [];
  assert.equal(await auth.getMemberSession(true), null);
  assert.equal(s.queries.length, 0);
});

test("navigation feedback follows the router's pending signal and disappears when navigation finishes", async () => {
  const previousDocument = globalThis.document;
  globalThis.document = { body: {} };
  globalThis.__navPending = false;
  try {
    const { NavigationFeedback } = await bundle(
      "export * from './components/shared/navigation-link'",
      {
        "next/link": `export function useLinkStatus(){return {pending:globalThis.__navPending}};export default function Link({children}){return children}`,
        "react-dom": `export const createPortal=(content,target)=>content`,
      },
    );
    assert.equal(NavigationFeedback(), null);
    globalThis.__navPending = true;
    const html = renderToStaticMarkup(NavigationFeedback());
    assert.match(html, /role="status"/);
    assert.match(html, /Loading page/);
    assert.match(html, /navigation-progress/);
    globalThis.__navPending = false;
    assert.equal(NavigationFeedback(), null);
  } finally {
    globalThis.document = previousDocument;
  }
});

test("workspace and initial page loaders provide accessible branded placeholders", async () => {
  const { PageLoading, AppLoading } = await bundle(
    "export * from './components/shared/page-loading'",
  );
  for (const component of [PageLoading, AppLoading]) {
    const html = renderToStaticMarkup(React.createElement(component));
    assert.match(html, /CoovantaOS/);
    assert.match(html, /aria-busy="true"/);
    assert.match(html, /role="status"/);
    assert.match(html, /motion-safe:animate-spin/);
    assert.match(html, /coovantaos-mark\.png/);
    assert.doesNotMatch(html, />Loading|>Preparing|>T</);
  }
});

test("administrative role labels hide internal names and preserve other roles", async () => {
  const { displayRole } = await bundle("export * from './lib/display-role'");
  for (const role of ["super_admin", "super-admin", "Super Admin", "super administrator"])
    assert.equal(displayRole(role), "Administrative");
  for (const role of ["admin", "auditor", "support", "loan_officer"])
    assert.equal(displayRole(role), role);
});

test("public analytics require a current opt-in and strip private URL details", async () => {
  const { readChoice, saveChoice, filterPageView } = await bundle(
    "export * from './lib/website-preferences'",
  );
  const oldDoc = globalThis.document,
    oldUrl = globalThis.location;
  const root = "https://www.coovantaos.com.ng";
  const setPage = (url) => {
    globalThis.location = new URL(url);
  };
  const event = () => ({ type: "pageview", url: location.href });
  try {
    setPage(root + "/contact?email=private#message");
    let raw = "session=existing";
    globalThis.document = {
      get cookie() {
        return raw;
      },
      set cookie(value) {
        raw = value;
      },
    };
    assert.equal(readChoice(), null);
    assert.equal(filterPageView(event()), null);
    assert.equal(saveChoice("essential"), true);
    assert.equal(filterPageView(event()), null);
    assert.equal(saveChoice("analytics"), true);
    assert.match(
      raw,
      /^__Host-coovanta_privacy_v1=analytics; Path=\/; Max-Age=15552000; SameSite=Lax; Secure$/,
    );
    assert.deepEqual(filterPageView(event()), {
      type: "pageview",
      url: root + "/contact",
    });
    assert.equal(filterPageView({ ...event(), type: "event" }), null);
    assert.equal(
      filterPageView({ ...event(), url: "https://example.org/contact" }),
      null,
    );
    for (const address of [
      root + "/auth/register-org",
      root + "/auth/login",
      root + "/member/dashboard",
      root + "/staff/login",
      root + "/account",
      root + "/api/admin",
      "https://example.coovantaos.com.ng/",
      "https://coovantaos-access.coovantaos.workers.dev/",
    ]) {
      setPage(address);
      assert.equal(filterPageView(event()), null, address);
    }
    setPage(root + "/");
    assert.ok(filterPageView(event()));
    saveChoice("essential");
    assert.equal(filterPageView(event()), null);
    raw = "__Host-coovanta_privacy_v1=unknown";
    assert.equal(readChoice(), null);
    raw =
      "__Host-coovanta_privacy_v1=analytics; __Host-coovanta_privacy_v1=essential";
    assert.equal(filterPageView(event()), null);
    globalThis.document = {
      get cookie() {
        throw Error("disabled");
      },
    };
    assert.equal(readChoice(), null);
    assert.equal(saveChoice("analytics"), false);
    assert.equal(filterPageView(event()), null);
  } finally {
    globalThis.document = oldDoc;
    globalThis.location = oldUrl;
  }
});
