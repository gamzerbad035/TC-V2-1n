import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { readFileSync, readdirSync } from "node:fs";
const root = new URL("../", import.meta.url).pathname;
async function bundle(entry, mocks = {}) {
  // Host isolation is covered by tenant-portals.test; these tests keep their localhost context.
  mocks = {"@/lib/tenant-host": `export const currentHost=async()=>'';export const requiresTenantHost=()=>false;export const platformHostAllowed=()=>true;export const requestTenant=async()=>null;export const tenantMatchesOrganization=async()=>true;export const browserAccountHref=async(id,portal)=>portal==='member'?'/member/dashboard':portal==='staff'?'/staff/dashboard':'/auth/cooperative';export const requirePlatformHost=async()=>{};export const resolveHostTenant=async()=>null;export class TenantHostError extends Error{}`, ...mocks};
  const result = await build({
    stdin: { contents: entry, resolveDir: root, loader: "ts" },
    bundle: true,
    write: false,
    platform: "node",
    format: "esm",
    tsconfig: root + "tsconfig.json",
    plugins: [
      {
        name: "boundaries",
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
  return import(
    "data:text/javascript;base64," +
      Buffer.from(result.outputFiles[0].text).toString("base64")
  );
}
test("platform access retains native MFA, confirmed identity and active role; outages are retryable", async () => {
  const { verifiedPlatformActor: verify, isTemporaryAuthError: temporary } =
    await bundle(`export * from './lib/platform-access'`, { "@/lib/portal-session": `export const portalSession=async()=>({payload:{userId:"owner"}})` });
  const user = {
    id: "owner",
    email: "owner@example.test",
    email_confirmed_at: "2026-01-01",
  };
  const state = {
    owner: { id: "role", full_name: "Owner" },
    roleError: null,
    mfaError: null,
    aal: "aal2",
  };
  const filters = [];
  const q = {
    select: () => q,
    eq: (...a) => {
      filters.push(a);
      return q;
    },
    maybeSingle: async () => ({ data: state.owner, error: state.roleError }),
  };
  const admin = { from: () => q };
  const client = {
    auth: {
      mfa: {
        getAuthenticatorAssuranceLevel: async () => ({
          data: { currentLevel: state.aal },
          error: state.mfaError,
        }),
      },
    },
  };
  assert.equal((await verify(client, admin, user)).user, user);
  assert.ok(filters.some(([k, v]) => k === "user_id" && v === "owner"));
  assert.ok(filters.some(([k, v]) => k === "status" && v === "active"));
  assert.ok(filters.some(([k,v])=>k==="role" && v==="super_admin"));
  assert.equal(await verify(client, admin, null), null);
  assert.equal(
    await verify(client, admin, { ...user, email_confirmed_at: null }),
    null,
  );
  state.aal = "aal1";
  assert.equal(await verify(client, admin, user), null);
  state.aal = "aal2";
  state.owner = null;
  assert.equal(await verify(client, admin, user), null);
  state.roleError = { code: "PGRST000" };
  await assert.rejects(() => verify(client, admin, user), /retry/i);
  state.roleError = null;
  state.owner = { id: "role" };
  state.mfaError = { status: 503 };
  await assert.rejects(() => verify(client, admin, user), /retry/i);
  state.mfaError = { status: 401 };
  assert.equal(await verify(client, admin, user), null);
  assert.equal(
    temporary({ name: "AuthSessionMissingError", status: 400 }),
    false,
  );
  assert.equal(temporary({ name: "AuthRetryableFetchError", status: 0 }), true);
});
test("all super-admin pages use the shared guard; redirect remains outside subscriptions catch", async () => {
  const paths = [
    "page.tsx",
    ...readdirSync(root + "app/auth/super_admin", { withFileTypes: true })
      .filter((d) => d.isDirectory() && d.name !== "login")
      .map((d) => d.name + "/page.tsx"),
  ];
  assert.ok(paths.length >= 9);
  paths.push("organizations/[id]/page.tsx");
  for (const p of paths) {
    const source = readFileSync(root + "app/auth/super_admin/" + p, "utf8");
    assert.match(source, /await requirePlatformActor\(\)/, p);
    assert.doesNotMatch(
      source,
      /auth\/login|auth\.getUser|\.from\("super_admins"\)/,
      p,
    );
  }
  const sub = readFileSync(
    root + "app/auth/super_admin/subscriptions/page.tsx",
    "utf8",
  );
  assert.ok(sub.indexOf("await requirePlatformActor()") < sub.indexOf("try {"));
  let actor = { userId: "owner" };
  globalThis.__platformPage = () => actor;
  const guard = await bundle(`export * from './lib/console/page-access'`, {
    "./server": `export const platformActor=async()=>globalThis.__platformPage()`,
    "next/navigation": `export const redirect=(url)=>{throw Error('REDIRECT '+url)}`,
  });
  assert.equal((await guard.requirePlatformActor()).userId, "owner");
  actor = null;
  await assert.rejects(
    () => guard.requirePlatformActor(),
    /REDIRECT \/auth\/super_admin\/login/,
  );
  globalThis.__platformPage = () => {
    throw Error("temporary outage");
  };
  await assert.rejects(() => guard.requirePlatformActor(), /temporary outage/);
  delete globalThis.__platformPage;
});
test("middleware uses super-admin login for each protected page, preserves refreshed cookies and returns 503 on outage", async () => {
  const state = {
    user: null,
    error: null,
    roleError: null,
    owner: { id: "owner" },
    aal: "aal2",
    refresh: false,
  };
  globalThis.__platformProxy = state;
  const mocks = {
    "@/lib/portal-session": `export const portalSession=async()=>({payload:{userId:"owner"}})`,
    "@/lib/cooperative-access": `export const COOPERATIVE_LOGIN_COOKIE='coop'; export const cooperativeLoginScope=async()=>null;export const cooperativeMfaSatisfied=async()=>false`,
    "@/lib/member-auth": `export const getMemberSession=async()=>null`,
    "@/lib/staff-auth": `export const getStaffSession=async()=>null`,
    "./server": `export function createAdminClient(){const q={select:()=>q,eq:()=>q,maybeSingle:async()=>({data:globalThis.__platformProxy.owner,error:globalThis.__platformProxy.roleError})};return {from:()=>q}}`,
    "@/lib/browser-account": `export const getBrowserAccount=async()=>null`,
    "@supabase/ssr": `export function createServerClient(a,b,options){return {auth:{getUser:async()=>{const s=globalThis.__platformProxy;if(s.refresh)options.cookies.setAll([{name:'refreshed',value:'fresh',options:{path:'/'}}]);return {data:{user:s.user},error:s.error}},mfa:{getAuthenticatorAssuranceLevel:async()=>({data:{currentLevel:globalThis.__platformProxy.aal},error:null})}}}}`,
    "next/server": `export class NextResponse extends Response {constructor(body,opts){super(body,opts);const values=new Map();this.cookies={set:(...a)=>{const c=typeof a[0]==='object'?a[0]:{name:a[0],value:a[1]};values.set(c.name,c)},getAll:()=>[...values.values()]}}static next(){return new NextResponse(null,{status:200})}static redirect(url){return new NextResponse(null,{status:307,headers:{location:String(url)}})}static json(body,opts){return new NextResponse(JSON.stringify(body),opts)}}`,
  };
  const { updateSession } = await bundle(
    `export * from './lib/supabase/proxy'`,
    mocks,
  );
  const request = (path) => {
    const r = new Request("http://localhost:41827" + path);
    r.nextUrl = new URL(r.url);
    r.cookies = { getAll: () => [], set: () => {}, get: () => null };
    return r;
  };
  for (const path of [
    "",
    "/broadcasts",
    "/settings",
    "/activity",
    "/reports",
    "/approvals",
    "/organizations",
    "/subscriptions",
    "/create-cooperative",
  ]) {
    const r = await updateSession(request("/auth/super_admin" + path));
    assert.equal(r.status, 307);
    assert.equal(
      r.headers.get("location"),
      "http://localhost:41827/auth/super_admin/login",
    );
  }
  state.user = { id: "owner", email_confirmed_at: "2026-01-01" };
  state.refresh = true;
  let r = await updateSession(request("/auth/super_admin/broadcasts"));
  assert.equal(r.status, 200);
  assert.equal(r.cookies.getAll()[0].value, "fresh");
  state.roleError = { code: "PGRST000" };
  r = await updateSession(request("/auth/super_admin/broadcasts"));
  assert.equal(r.status, 503);
  assert.equal(r.headers.get("location"), null);
  assert.equal(r.cookies.getAll()[0].value, "fresh");
  state.roleError = null;
  state.error = { status: 503 };
  assert.equal(
    (await updateSession(request("/auth/super_admin/settings"))).status,
    503,
  );
  state.error = null;
  state.aal = "aal1";
  assert.equal(
    (await updateSession(request("/auth/super_admin/broadcasts"))).status,
    307,
  );
  assert.equal(
    (await updateSession(request("/api/super_admin/activity"))).status,
    403,
  );
  delete globalThis.__platformProxy;
});
