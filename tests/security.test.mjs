import { test, before } from "node:test";
import assert from "node:assert/strict";
import {
  readFileSync,
  readdirSync,
  writeFileSync,
  mkdtempSync,
  rmSync,
} from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { build } from "esbuild";

const root = new URL("../", import.meta.url).pathname;

test("database migration: expiry, one-time actions, rate limits, tenant isolation, atomic repayments and replay protection", async () => {
  const db = new PGlite();
  try {
    await db.exec(
      readFileSync(new URL("./fixtures/schema.sql", import.meta.url), "utf8"),
    );
    await db.exec(
      readFileSync(new URL("./fixtures/triggers.sql", import.meta.url), "utf8"),
    );
    for (const name of readdirSync(root + "supabase/migrations").sort())
      await db.exec(readFileSync(root + "supabase/migrations/" + name, "utf8"));
    const result = await db.exec(
      readFileSync(new URL("./security.sql", import.meta.url), "utf8"),
    );
    assert.match(JSON.stringify(result), /PASS/);
    // Check real RLS execution, beyond the helper predicates tested by security.sql.
    await db.exec(
      `select set_config('request.jwt.claims',jsonb_build_object('sub',(select id from auth.users limit 1),'role','authenticated','aal','aal1')::text,false); set role authenticated;`,
    );
    assert.equal(
      (
        await db.query(
          "select count(*)::int as count from public.organizations",
        )
      ).rows[0].count,
      1,
    );
    assert.equal(
      (await db.query("select count(*)::int as count from public.members"))
        .rows[0].count,
      1,
    );
    await assert.rejects(
      db.query("select * from public.auth_action_tokens"),
      /permission denied/,
    );
    await assert.rejects(
      db.query("select public.consume_member_auth_action('x','verify',null)"),
      /permission denied/,
    );
    await db.exec("reset role; set role anon;");
    await assert.rejects(
      db.query("select * from public.members"),
      /permission denied/,
    );
    await db.exec("reset role;");
    // Native MFA is required for platform-wide database access.
    await db.exec(
      `insert into public.super_admins(user_id,email,full_name,status,role) select id,email,'Test owner','active','super_admin' from auth.users;`,
    );
    assert.equal(
      (await db.query("select private.is_platform_admin() as allowed")).rows[0]
        .allowed,
      false,
    );
    await db.exec(
      `select set_config('request.jwt.claims', jsonb_set(current_setting('request.jwt.claims')::jsonb,'{aal}','"aal2"')::text,false)`,
    );
    assert.equal(
      (await db.query("select private.is_platform_admin() as allowed")).rows[0]
        .allowed,
      true,
    );
  } finally {
    await db.close();
  }
});

let auth, proxy;
const state = { cookies: new Map(), tables: {}, user: null, aal: "aal1" };
globalThis.__trustcoopTest = state;
before(async () => {
  process.env.JWT_SECRET = "unit-test-app-secret-with-at-least-32-chars";
  process.env.SUPER_ADMIN_JWT_SECRET =
    "unit-test-owner-secret-with-at-least-32-chars";
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.invalid";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "test-only";
  const client = `
 const state = globalThis.__trustcoopTest;
 function query(table) { const filters=[]; const q={select(){return q},eq(k,v){filters.push(r=>r[k]===v);return q},in(k,values){filters.push(r=>values.includes(r[k]));return q},maybeSingle:async()=>{if(state.lookupError===table)return {data:null,error:{message:'temporary lookup outage'}};const rows=(state.tables[table]||[]).filter(r=>filters.every(f=>f(r)));return rows.length>1?{data:null,error:{message:'multiple rows'}}:{data:rows[0]||null,error:null}}};return q; }
 export function createAdminClient(){return {from:query}}
 export function createClient(){return {auth:{getUser:async()=>({data:{user:state.user}}),getSession:async()=>({data:{session:state.nativeSession}}),mfa:{getAuthenticatorAssuranceLevel:async()=>({data:{currentLevel:state.aal}})}}}}
 export const createServerClient=createClient;
 `;
  const mock = {
    "next/headers": `export async function headers(){return new Headers()} export async function cookies(){ const s=globalThis.__trustcoopTest;return {get:n=>s.cookies.has(n)?{value:s.cookies.get(n)}:undefined,set:(n,v)=>s.cookies.set(n,v),delete:n=>s.cookies.delete(n)} }`,
    "@/lib/supabase/server": client,
    "./server": client,
    "@/lib/browser-account": `export const getBrowserAccount=async()=>null`,
    "@supabase/ssr": client,
    "next/server": `export class NextResponse extends Response { cookies={getAll:()=>[],set:()=>{}};static next(){return new NextResponse(null,{status:200})};static json(body,options={}){return new NextResponse(JSON.stringify(body),{...options,headers:{'content-type':'application/json'}})};static redirect(url){return new NextResponse(null,{status:307,headers:{location:url.toString()}})}}`,
  };
  const result = await build({
    stdin: {
      contents: `export * from './lib/member-auth'; export {createSuperAdminSession} from './lib/super-admin-auth'; export {updateSession} from './lib/supabase/proxy'; export {getStaffSession,createStaffSession} from './lib/staff-auth'; export {issueCooperativeLogin,validCooperativeLogin,cooperativeMfaSatisfied} from './lib/cooperative-access'`,
      resolveDir: root,
      loader: "ts",
    },
    bundle: true,
    write: false,
    platform: "node",
    format: "esm",
    tsconfig: root + "tsconfig.json",
    plugins: [
      {
        name: "test-boundaries",
        setup(b) {
          b.onResolve({ filter: /.*/ }, (args) =>
            args.path in mock ? { path: args.path, namespace: "mock" } : null,
          );
          b.onLoad({ filter: /.*/, namespace: "mock" }, (args) => ({
            contents: mock[args.path],
            loader: "js",
          }));
        },
      },
    ],
  });
  const folder = mkdtempSync("/tmp/trustcoop-auth-test-");
  writeFileSync(folder + "/auth.mjs", result.outputFiles[0].text);
  try {
    auth = await import("file://" + folder + "/auth.mjs");
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
  proxy = auth.updateSession;
});
const member = {
  id: "member-a",
  organization_id: "org-a",
  status: "active",
  email_verified: true,
  auth_version: 0,
  organizations: { status: "active" },
  password_changed: true,
};
const signedData = {
  memberId: "member-a",
  memberPublicId: "MEM-A",
  organizationId: "org-a",
  organizationName: "A",
  cooperativeId: "COOP-A",
  email: "a@example.invalid",
  fullName: "Member A",
  status: "active",
};
function reset() {
  state.cookies.clear();
  state.tables = { members: [{ ...member }] };
  state.user = null;
  state.aal = "aal1";
}
function request(path, method = "GET", origin) {
  const url = new URL("http://127.0.0.1:45678" + path);
  return {
    url: url.href,
    nextUrl: url,
    method,
    headers: new Headers(origin ? { origin } : {}),
    cookies: {
      get: (n) =>
        state.cookies.has(n) ? { value: state.cookies.get(n) } : undefined,
      getAll: () => [],
      set: () => {},
    },
  };
}

test("member cookies: reject unsigned and tampered sessions; accept genuine JWT; revoke after password change or suspension", async () => {
  reset();
  state.cookies.set(
    "member_session",
    JSON.stringify({ ...signedData, expiresAt: Date.now() + 60000 }),
  );
  assert.equal(await auth.getMemberSession(), null);
  await auth.createMemberSession(signedData);
  const token = state.cookies.get("member_session");
  assert.equal((await auth.getMemberSession()).memberId, "member-a");
  state.cookies.set("member_session", token.slice(0, -3) + "abc");
  assert.equal(await auth.getMemberSession(), null);
  state.cookies.set("member_session", token);
  state.tables.members[0].auth_version = 1;
  assert.equal(await auth.getMemberSession(), null);
  state.tables.members[0].auth_version = 0;
  state.tables.members[0].status = "suspended";
  assert.equal(await auth.getMemberSession(), null);
});
test("session audiences prevent a staff JWT being used as a member cookie", async () => {
  reset();
  await auth.createStaffSession({
    staffDbId: "staff-a",
    staffUserId: "user-a",
    email: "a@example.invalid",
    fullName: "A",
    role: "admin",
    organizationId: "org-a",
    organizationSlug: "a",
    organizationName: "A",
  });
  state.cookies.set("member_session", state.cookies.get("staff_session"));
  assert.equal(await auth.getMemberSession(), null);
});
test("middleware rejects anonymous privileged APIs and pages and cross-site mutations", async () => {
  reset();
  assert.equal(
    (await proxy(request("/api/cooperative/members/a/approve", "POST"))).status,
    401,
  );
  assert.equal((await proxy(request("/auth/cooperative"))).status, 307);
  assert.equal(
    (await proxy(request("/api/member/loan/repay", "POST"))).status,
    401,
  );
  assert.equal(
    (
      await proxy(
        request("/api/member/auth/login", "POST", "https://attacker.invalid"),
      )
    ).status,
    403,
  );
});
test("super-admin gate requires current database role AND native aal2", async () => {
  reset();
  state.user = { id: "user-a", email_confirmed_at: "2026-10-18T00:00:00Z" };
  state.tables.super_admins = [
    { id: "owner-a", user_id: "user-a", status: "active", role: "super_admin" },
  ];
  assert.equal((await proxy(request("/api/admin/super-admins"))).status, 403);
  state.aal = "aal2";
  assert.equal((await proxy(request("/api/admin/super-admins"))).status, 403);
  await auth.createSuperAdminSession({superAdminId:"owner-a",userId:"user-a",email:"owner@example.invalid",fullName:"Owner",role:"super_admin"});
  assert.equal((await proxy(request("/api/admin/super-admins"))).status, 200);
  state.tables.super_admins[0].role="support_handler";
  assert.equal((await proxy(request("/api/admin/super-admins"))).status, 403);
  state.tables.super_admins[0].role="super_admin";
  state.user.email_confirmed_at = null;
  assert.equal((await proxy(request("/api/admin/super-admins"))).status, 403);
  state.user.email_confirmed_at = "2026-10-18T00:00:00Z";
  state.tables.super_admins[0].status = "suspended";
  assert.equal((await proxy(request("/api/admin/super-admins"))).status, 403);
});
test("missing app secret never falls back to the Supabase signing key", async () => {
  reset();
  const saved = process.env.JWT_SECRET;
  delete process.env.JWT_SECRET;
  process.env.SUPABASE_JWT_SECRET = "supabase-secret-is-not-an-app-session-key";
  await assert.rejects(auth.createMemberSession(signedData), /JWT_SECRET/);
  process.env.JWT_SECRET = saved;
});

test("expired and malformed cooperative subscriptions cannot bypass renewal, while logout remains available", async () => {
  reset();
  state.user = { id: "admin-user", email_confirmed_at: "2026-01-01" };
  state.nativeSession = {
    access_token:
      "eyJhbGciOiJub25lIn0." +
      Buffer.from(
        JSON.stringify({ session_id: "native-admin-session" }),
      ).toString("base64url") +
      ".x",
  };
  await auth.issueCooperativeLogin(
    "admin-user",
    "org-a",
    state.nativeSession.access_token,
  );
  state.tables.organization_admins = [
    { user_id: "admin-user", status: "active", organization_id: "org-a" },
  ];
  for (const end of [null, "invalid-date", "2000-01-01T00:00:00Z"]) {
    state.tables.organizations = [
      {
        id: "org-a",
        status: "active",
        subscription_status: "active",
        subscription_end_date: end,
      },
    ];
    assert.equal(
      (await proxy(request("/api/cooperative/announcements"))).status,
      403,
    );
    assert.equal(
      (await proxy(request("/api/cooperative/logout", "POST"))).status,
      200,
    );
    assert.equal(
      (await proxy(request("/auth/cooperative/subscription"))).status,
      200,
    );
  }
});

test("cooperative gates require a signed ID-login grant bound to native session and current tenant; enrolled MFA requires aal2", async () => {
  reset();
  state.user = {
    id: "admin-user",
    email_confirmed_at: "2026-01-01",
    factors: [],
  };
  state.nativeSession = {
    access_token:
      "eyJhbGciOiJub25lIn0." +
      Buffer.from(
        JSON.stringify({ session_id: "native-admin-session" }),
      ).toString("base64url") +
      ".x",
  };
  state.tables.organization_admins = [
    { user_id: "admin-user", status: "active", organization_id: "org-a" },
  ];
  state.tables.organizations = [
    {
      id: "org-a",
      status: "active",
      subscription_status: "active",
      subscription_end_date: "2099-01-01",
    },
  ];
  assert.equal((await proxy(request("/api/cooperative/members"))).status, 401);
  await auth.issueCooperativeLogin(
    "admin-user",
    "org-b",
    state.nativeSession.access_token,
  );
  assert.equal((await proxy(request("/api/cooperative/members"))).status, 401);
  await auth.issueCooperativeLogin(
    "admin-user",
    "org-a",
    state.nativeSession.access_token,
  );
  const grant = state.cookies.get("cooperative_id_login");
  assert.equal((await proxy(request("/api/cooperative/members"))).status, 200);
  state.user.factors = [{ status: "verified", factor_type: "totp" }];
  assert.equal((await proxy(request("/api/cooperative/members"))).status, 403);
  const redirect = await proxy(request("/auth/cooperative"));
  assert.match(redirect.headers.get("location"), /auth\/mfa/);
  state.aal = "aal2";
  assert.equal((await proxy(request("/api/cooperative/members"))).status, 200);
  state.nativeSession.access_token =
    "eyJhbGciOiJub25lIn0." +
    Buffer.from(JSON.stringify({ session_id: "another-session" })).toString(
      "base64url",
    ) +
    ".x";
  assert.equal((await proxy(request("/api/cooperative/members"))).status, 401);
  state.cookies.set("cooperative_id_login", grant.slice(0, -8) + "tampered");
  assert.equal((await proxy(request("/api/cooperative/members"))).status, 401);
});

test("cooperative access scopes multiple role rows to the signed tenant and distinguishes lookup outages from missing permissions", async () => {
  reset();
  state.user = { id: "admin-user", email_confirmed_at: "2026-01-01" };
  state.nativeSession = {
    access_token:
      "eyJhbGciOiJub25lIn0." +
      Buffer.from(JSON.stringify({ session_id: "scoped-session" })).toString(
        "base64url",
      ) +
      ".x",
  };
  state.tables.organization_admins = [
    { user_id: "admin-user", status: "active", organization_id: "org-a" },
    { user_id: "admin-user", status: "active", organization_id: "org-b" },
  ];
  state.tables.organizations = [
    {
      id: "org-a",
      status: "active",
      subscription_status: "active",
      subscription_end_date: "2099-01-01",
    },
  ];
  await auth.issueCooperativeLogin(
    "admin-user",
    "org-a",
    state.nativeSession.access_token,
  );
  assert.equal((await proxy(request("/api/cooperative/activity"))).status, 200);
  state.lookupError = "organization_admins";
  const result = await proxy(request("/api/cooperative/activity"));
  assert.equal(result.status, 503);
  assert.match(await result.text(), /Retry shortly/);
  state.lookupError = null;
});
