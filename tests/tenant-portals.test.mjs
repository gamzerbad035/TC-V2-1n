import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { readFileSync, readdirSync, writeFileSync, unlinkSync } from "node:fs";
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
import { PGlite } from "@electric-sql/pglite";
test("cooperative addresses are unique, reserved safely during pending registration, and only platform administrators can change them with an atomic history entry", async () => {
  const db = new PGlite();
  try {
    await db.exec(readFileSync(root + "tests/fixtures/schema.sql", "utf8"));
    await db.exec(readFileSync(root + "tests/fixtures/triggers.sql", "utf8"));
    for (const name of readdirSync(root + "supabase/migrations").sort())
      await db.exec(readFileSync(root + "supabase/migrations/" + name, "utf8"));
    const a = crypto.randomUUID(),
      b = crypto.randomUUID(),
      actor = crypto.randomUUID();
    await db.query(
      "insert into organizations(id,name,email,cooperative_id,slug,status,subscription_plan)values($1,'Unity','one@example.invalid','COOPONE','unity-one','pending','trial')",
      [a],
    );
    await db.query(
      "insert into organizations(id,name,email,cooperative_id,slug,status,subscription_plan)values($1,'Unity','two@example.invalid','COOPTWO','unity-two','active','trial')",
      [b],
    );
    const rows = (
      await db.query(
        "select portal_subdomain from organizations where id=any($1::uuid[]) order by portal_subdomain",
        [[a, b]],
      )
    ).rows.map((r) => r.portal_subdomain);
    assert.deepEqual(rows, ["unity", "unity-1"]);
    await assert.rejects(
      db.query(
        "update organizations set portal_subdomain='unity' where id=$1",
        [b],
      ),
      /unique|duplicate/,
    );
    for (const name of [
      "admin",
      "member",
      "www",
      "unity-",
      "console-01234567890123456789012345678901",
    ])
      await assert.rejects(
        db.query("update organizations set portal_subdomain=$1 where id=$2", [
          name,
          b,
        ]),
        /valid cooperative address/,
      );
    await assert.rejects(
      db.query(
        "select update_cooperative_subdomain($1,$2,'unity-new','Approved address correction')",
        [a, actor],
      ),
      /Platform administrator/,
    );
    await db.query(
      "insert into auth.users(id,email)values($1,'operator@example.invalid')",
      [actor],
    );
    await db.query(
      "insert into super_admins(user_id,email,full_name,role,status)values($1,'operator@example.invalid','Operator','super_admin','active')",
      [actor],
    );
    const result = (
      await db.query(
        "select update_cooperative_subdomain($1,$2,'unity-new','Approved address correction') as r",
        [a, actor],
      )
    ).rows[0].r;
    assert.equal(result.success, true);
    assert.equal(
      (
        await db.query(
          "select cooperative_subdomain_available('unity') as available",
        )
      ).rows[0].available,
      false,
    );
    await assert.rejects(
      db.query(
        "update organizations set portal_subdomain='unity' where id=$1",
        [b],
      ),
      /already reserved/,
    );
    assert.equal(
      (
        await db.query(
          "select portal_subdomain from organizations where id=$1",
          [b],
        )
      ).rows[0].portal_subdomain,
      "unity-1",
    );
    const history = (
      await db.query(
        "select actor_id,previous_subdomain,new_subdomain,reason from private.cooperative_portal_history where organization_id=$1",
        [a],
      )
    ).rows;
    assert.equal(history.length, 1);
    assert.equal(history[0].actor_id, actor);
    assert.equal(history[0].previous_subdomain, "unity");
    assert.equal(history[0].new_subdomain, "unity-new");
    const grants = await db.query(
      "select has_function_privilege('anon','public.update_cooperative_subdomain(uuid,uuid,text,text)','EXECUTE') a,has_function_privilege('authenticated','public.update_cooperative_subdomain(uuid,uuid,text,text)','EXECUTE') b",
    );
    assert.deepEqual(grants.rows[0], { a: false, b: false });
  } finally {
    await db.close();
  }
});
test("real host resolver accepts approved tenants only, ignores forwarded host and denies cross-cooperative access independently of middleware", async () => {
  const s = {
    host: "unity.coovantaos.com.ng",
    status: "active",
    error: null,
    queries: [],
  };
  globalThis.__tenantResolver = s;
  const m = await bundle("export * from './lib/tenant-host'", {
    react: `export const cache=f=>f`,
    "next/headers": `export const headers=async()=>new Headers({host:globalThis.__tenantResolver.host,'x-forwarded-host':'other.coovantaos.com.ng'})`,
    "@/lib/supabase/server": `export function createAdminClient(){const s=globalThis.__tenantResolver;const q={select:()=>q,eq:(k,v)=>{s.queries.push([k,v]);return q},maybeSingle:async()=>({data:s.status?{id:'org-unity',name:'Unity',cooperative_id:'COOPONE',portal_subdomain:'unity',status:s.status}:null,error:s.error})};return {from:()=>q}}`,
  });
  assert.equal((await m.requestTenant()).id, "org-unity");
  assert.ok(
    s.queries.some(([k, v]) => k === "portal_subdomain" && v === "unity"),
  );
  assert.equal(await m.tenantMatchesOrganization("org-unity"), true);
  assert.equal(await m.tenantMatchesOrganization("org-other"), false);
  for (const state of ["pending", "rejected", "suspended", null]) {
    s.status = state;
    await assert.rejects(m.requestTenant, /not available/);
  }
  s.error = { code: "PGRST000" };
  await assert.rejects(m.requestTenant, /temporarily unavailable/);
  s.error = null;
  s.status = "active";
  for (const h of [
    "www.coovantaos.com.ng",
    "cooperative.coovantaos.com.ng",
    "admin.coovantaos.com.ng",
  ]) {
    s.host = h;
    await assert.rejects(m.requestTenant, /cooperative.*website/);
  }
  s.host = "branch.vercel.app";
  await assert.rejects(m.requestTenant, /cooperative.*website/);
  s.host = "localhost:44787";
  assert.equal(await m.requestTenant(), null);
  delete globalThis.__tenantResolver;
});
test("registration refuses a missing/reserved address before creating an Auth identity", async () => {
  let calls = 0;
  globalThis.__tenantAuth = () => calls++;
  const m = await bundle(
    "export * from './app/api/cooperative/register/route'",
    {
      "next/server": `export const after=()=>{};export const NextResponse={json:(b,o)=>Response.json(b,o)}`,
      "@/lib/turnstile": `export const guardTurnstile=async()=>null`,
      "@/lib/cooperative-account-setup": `export const ensureCooperativeAccount=async()=>{}`,
      "@/lib/cooperative-registration-notifications": `export const sendRegistrationOpened=async()=>true`,
      "@/lib/cooperative-onboarding": `export const beginCooperativeOnboarding=async()=>({})`,
      "@/lib/cooperative-email-code": `export const registrationEmailVerified=async()=>true;export const clearRegistrationEmail=async()=>{}`,
      "@/lib/auth-actions": `export const allowAuthRequest=async()=>true`,
      "@/lib/supabase/admin": `export const createAdminClient=()=>{globalThis.__tenantAuth();throw Error('Unexpected database access')}`,
    },
  );
  for (const portalSubdomain of [
    undefined,
    "admin",
    "console-01234567890123456789012345678901",
    "bad.name",
  ]) {
    const r = await m.POST(
      new Request("https://www.coovantaos.com.ng/api/cooperative/register", {
        method: "POST",
        body: JSON.stringify({ portalSubdomain }),
      }),
    );
    assert.equal(r.status, 400);
  }
  assert.equal(calls, 0);
  delete globalThis.__tenantAuth;
});
test("member login applies the host tenant to both email and Member ID lookup, before issuing any session", async () => {
  const s = { filters: [], sessions: 0 };
  globalThis.__tenantMember = s;
  const m = await bundle("export * from './app/api/member/auth/login/route'", {
    "next/server": `export const NextResponse={json:(b,o)=>Response.json(b,o)}`,
    "@/lib/tenant-host": `export const requestTenant=async()=>({id:'org-unity'})`,
    "@/lib/turnstile": `export const guardTurnstile=async()=>null`,
    "@/lib/console/server": `export const recordAdminEvent=async()=>true`,
    "@/lib/auth-actions": `export const allowAuthRequest=async()=>true`,
    "@/lib/member-auth": `export const createMemberSession=async()=>globalThis.__tenantMember.sessions++`,
    "@/lib/supabase/server": `export function createAdminClient(){const q={select:()=>q,eq:(k,v)=>{globalThis.__tenantMember.filters.push([k,v]);return q},limit:async()=>({data:[],error:null}),maybeSingle:async()=>({data:null,error:null})};return {from:()=>q}}`,
  });
  for (const body of [
    {
      email: "foreign@example.invalid",
      password: "Test!1234",
      loginMethod: "email",
    },
    { memberId: "MEMOTHER", password: "Test!1234", loginMethod: "memberId" },
  ]) {
    s.filters = [];
    const r = await m.POST(
      new Request("https://unity.coovantaos.com.ng/api/member/auth/login", {
        method: "POST",
        body: JSON.stringify(body),
      }),
    );
    assert.equal(r.status, 401);
    assert.ok(
      s.filters.some(([k, v]) => k === "organization_id" && v === "org-unity"),
    );
  }
  assert.equal(s.sessions, 0);
  delete globalThis.__tenantMember;
});
test("Turnstile hostname failures never enable submission, and server verification uses the real Host rather than the internal bind address", async () => {
  const m = await bundle(
    "export * from './lib/turnstile';export * from './lib/turnstile-errors'",
    {
      "next/server": `export const NextResponse={json:(b,o)=>Response.json(b,o)}`,
    },
  );
  assert.equal(m.turnstileFailure("110200").retryable, false);
  assert.equal(m.turnstileFailure("110600").retryable, true);
  const original = globalThis.fetch;
  process.env.TURNSTILE_SECRET_KEY = "fixture";
  process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY = "fixture";
  try {
    globalThis.fetch = async () => ({
      ok: true,
      json: async () => ({
        success: true,
        action: "login",
        hostname: "unity.coovantaos.com.ng",
      }),
    });
    assert.equal(
      await m.guardTurnstile(
        new Request("http://localhost:44787/api/member/auth/login", {
          headers: { host: "unity.coovantaos.com.ng" },
        }),
        "fixture-token",
        "login",
      ),
      null,
    );
    const r = await m.guardTurnstile(
      new Request("https://other.coovantaos.com.ng/api/member/auth/login"),
      "fixture-token",
      "login",
    );
    assert.equal(r.status, 400);
  } finally {
    globalThis.fetch = original;
    delete process.env.TURNSTILE_SECRET_KEY;
    delete process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  }
});

test("standalone business and cooperative signup share one permanent address namespace", async () => {
  const db = new PGlite();
  try {
    await db.exec(readFileSync(root+"tests/fixtures/schema.sql","utf8"));
    await db.exec(readFileSync(root+"tests/fixtures/triggers.sql","utf8"));
    for(const f of readdirSync(root+"supabase/migrations").sort())await db.exec(readFileSync(root+"supabase/migrations/"+f,"utf8"));
    const owner=crypto.randomUUID(),other=crypto.randomUUID();
    await db.query("insert into auth.users(id,email) values($1,'owner@example.invalid'),($2,'other@example.invalid')",[owner,other]);
    const register=(user,slug)=>db.query("select * from register_business_portal($1,'Shop',$2)",[user,slug]);
    const first=await register(owner,"hamed");
    assert.equal((await register(owner,"hamed")).rows[0].id,first.rows[0].id);
    await assert.rejects(register(other,"hamed"));
    await assert.rejects(register(other,"www"));
    await assert.rejects(db.query("insert into organizations(id,name,email,cooperative_id,slug,portal_subdomain,status,subscription_plan) values($1,'Hamed','c@example.invalid','C123','hamed-coop','hamed','active','trial')",[crypto.randomUUID()]));
    assert.equal((await register(other,"kadumart")).rows[0].portal_subdomain,"kadumart");
  } finally { await db.close(); }
});
