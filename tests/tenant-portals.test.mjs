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
      "server-only": "",
      "next/server": `export const after=()=>{};export const NextResponse={json:(b,o)=>Response.json(b,o)}`,
      "@/lib/turnstile": `export const guardTurnstile=async()=>null`,
      "@/lib/cooperative-account-setup": `export const ensureCooperativeAccount=async()=>{}`,
      "@/lib/cooperative-registration-notifications": `export const sendRegistrationOpened=async()=>true`,
      "@/lib/cooperative-onboarding": `export const beginCooperativeOnboarding=async()=>({})`,
      "@/lib/cooperative-email-code": `export const registrationEmailVerified=async()=>true;export const registrationPhoneVerified=async()=>true;export const clearRegistrationEmail=async()=>{}`,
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

test("administrative creation commits the owner, address, staff access and wallet together; lockout survives retries and expires after a day", async () => {
  const db = new PGlite();
  try {
    await db.exec(readFileSync(root + "tests/fixtures/schema.sql", "utf8"));
    await db.exec(readFileSync(root + "tests/fixtures/triggers.sql", "utf8"));
    for (const name of readdirSync(root + "supabase/migrations").sort())
      await db.exec(readFileSync(root + "supabase/migrations/" + name, "utf8"));
    const actor = crypto.randomUUID(),
      owner = crypto.randomUUID(),
      missing = crypto.randomUUID();
    await db.query(
      "insert into auth.users(id,email)values($1,'op@example.invalid'),($2,'owner@example.invalid')",
      [actor, owner],
    );
    await db.query(
      "insert into super_admins(user_id,email,full_name,role,status)values($1,'op@example.invalid','Operator','super_admin','active')",
      [actor],
    );
    const create = (admin, user, plan = "trial") =>
      db.query(
        "select create_administrative_cooperative($1,$2,'Lake Cooperative','owner@example.invalid','08012345678','Sample address','Sample Owner',$3,'COOP12345678') as org",
        [admin, user, plan],
      );
    await assert.rejects(create(owner, actor), /Administrative access/);
    await assert.rejects(
      create(actor, owner, "invalid"),
      /Invalid cooperative/,
    );
    await assert.rejects(create(actor, missing), /foreign key/);
    assert.equal(
      (
        await db.query(
          "select cooperative_subdomain_available('lake-cooperative') as free",
        )
      ).rows[0].free,
      true,
    );
    const org = (await create(actor, owner)).rows[0].org;
    assert.equal(org.portal_subdomain, "lake-cooperative");
    const result = (
      await db.query(
        `select a.user_id,a.role,a.is_primary,o.status,o.subscription_status,
      (o.subscription_end_date-o.subscription_start_date)=interval '7 days' as trial,
      w.balance=0 as empty,cu.role as staff
      from organizations o join organization_admins a on a.organization_id=o.id
      join cooperative_wallets w on w.organization_id=o.id
      join cooperative_users cu on cu.organization_id=o.id where o.id=$1`,
        [org.id],
      )
    ).rows[0];
    assert.deepEqual(result, {
      user_id: owner,
      role: "super_admin",
      is_primary: true,
      status: "active",
      subscription_status: "trial",
      trial: true,
      empty: true,
      staff: "admin",
    });
    await assert.rejects(create(actor, owner), /already registered/);
    const key = "b".repeat(64);
    const run = async (action, id) =>
      (
        await db.query(
          "select administrative_sign_in_attempt($1,$2,$3) as retry",
          [key, id, action],
        )
      ).rows[0].retry;
    await db.exec("set role authenticated");
    await assert.rejects(
      run("begin", crypto.randomUUID()),
      /permission denied/,
    );
    await assert.rejects(create(actor, owner), /permission denied/);
    await db.exec("reset role; set role service_role");
    const attempt = async (action) => {
      const id = crypto.randomUUID();
      assert.equal(await run("begin", id), 0);
      assert.equal(await run("begin", crypto.randomUUID()), -1);
      return run(action, id);
    };
    for (const action of [
      "failure",
      "failure",
      "success",
      "failure",
      "release",
      "failure",
    ])
      assert.equal(await attempt(action), 0);
    assert.equal(await attempt("failure"), 86400);
    assert.ok((await run("begin", crypto.randomUUID())) > 86390);
    assert.ok((await run("check", crypto.randomUUID())) > 86390);
    await db.exec(
      "update private.administrative_sign_in set expires_at=now()-interval '1 second'",
    );
    assert.equal(await attempt("success"), 0);
    assert.equal(
      (
        await db.query(
          "select count(*)::int n from private.administrative_sign_in",
        )
      ).rows[0].n,
      0,
    );
  } finally {
    await db.close();
  }
});

test("administrative signup, invitation, owner login and account-wide password plus MFA lock", async () => {
  const db = new PGlite();
  const previousURL = process.env.NEXT_PUBLIC_SITE_URL;
  process.env.NEXT_PUBLIC_SITE_URL = "https://coovantaos.com.ng";
  const state = (globalThis.__adminFlow = {
    actor: null,
    emails: [],
    passwordCalls: 0,
    mfaCalls: 0,
  });
  try {
    await db.exec(readFileSync(root + "tests/fixtures/schema.sql", "utf8"));
    await db.exec(readFileSync(root + "tests/fixtures/triggers.sql", "utf8"));
    for (const name of readdirSync(root + "supabase/migrations").sort())
      await db.exec(readFileSync(root + "supabase/migrations/" + name, "utf8"));
    const actor = crypto.randomUUID(),
      email = "operator@example.invalid";
    await db.query("insert into auth.users(id,email) values($1,$2)", [
      actor,
      email,
    ]);
    await db.query(
      "insert into super_admins(user_id,full_name,email,role)values($1,'Operator',$2,'super_admin')",
      [actor, email],
    );
    const user = async (column, value) =>
      (await db.query(`select * from auth.users where ${column}=$1`, [value]))
        .rows[0];
    const userPasswords = new Map([[email, "Example!86"]]);
    state.db = {
      auth: {
        signInWithPassword: async ({ email, password }) => {
          state.passwordCalls++;
          if (userPasswords.get(email) !== password)
            return { error: { code: "invalid_credentials" } };
          return {
            data: {
              user: await user("email", email),
              session: { access_token: "fixture" },
            },
          };
        },
        getUser: async () => ({ data: { user: await user("id", actor) } }),
        mfa: {
          listFactors: async () => ({
            data: { totp: [{ id: "factor", status: "verified" }] },
          }),
          challenge: async () => ({ data: { id: "challenge" } }),
          challengeAndVerify: async () => {
            state.mfaCalls++;
            return { error: { code: "mfa_verification_failed" } };
          },
        },
        admin: {
          createUser: async ({ email, password }) => {
            if (userPasswords.has(email))
              return { error: { code: "email_exists" } };
            const id = crypto.randomUUID();
            await db.query("insert into auth.users(id,email) values($1,$2)", [
              id,
              email,
            ]);
            userPasswords.set(email, password);
            return { data: { user: { id } } };
          },
          getUserById: async (id) => ({ data: { user: await user("id", id) } }),
          generateLink: async () => ({
            data: { properties: { hashed_token: "fixture-link" } },
          }),
        },
      },
      rpc: async (fn, args) => {
        const params = Object.keys(args)
          .map((name, i) => name + "=>$" + (i + 1))
          .join(",");
        return {
          data: (
            await db.query(
              `select ${fn}(${params}) as result`,
              Object.values(args),
            )
          ).rows[0].result,
        };
      },
      from(table) {
        const keys = [],
          args = [];
        const rows = async () =>
          (
            await db.query(
              `select * from ${table} where ${keys.join(" and ")}`,
              args,
            )
          ).rows;
        const q = {
          select: () => q,
          eq: (column, value) => {
            args.push(value);
            keys.push(column + "=$" + args.length);
            return q;
          },
          maybeSingle: async () => ({ data: (await rows())[0] }),
          order: () => q,
          limit: async () => ({ data: await rows() }),
        };
        return q;
      },
    };
    const server =
      "export const createAdminClient=()=>globalThis.__adminFlow.db;export const createClient=async()=>globalThis.__adminFlow.db;";
    const handlers = await bundle(
      `
      export {POST as create} from "./app/api/admin/create-cooperative/route";
      export {POST as login} from "./app/api/super_admin/login/route";
      export {POST as mfa} from "./app/api/super_admin/verify-mfa/route";
      export {POST as owner} from "./app/api/auth/cooperative-login/route";
    `,
      {
        "next/server": "export const NextResponse=Response",
        "@/lib/supabase/server": server,
        "@/lib/supabase/admin": server,
        "@/lib/console/server":
          "export const platformActor=async()=>globalThis.__adminFlow.actor;export const recordAdminEvent=async()=>true",
        "@/lib/auth-actions": "export const allowAuthRequest=async()=>true",
        "@/lib/tenant-host":
          "export const requirePlatformHost=async()=>{};export const requestTenant=async()=>globalThis.__adminFlow.tenant",
        "@/lib/turnstile": "export const guardTurnstile=async()=>null",
        "@/lib/super-admin-auth":
          'export const createSuperAdminSession=async()=>{throw Error("unexpected session")}',
        "@/lib/cooperative-access":
          "export const issueCooperativeLogin=async(user,org)=>{globalThis.__adminFlow.loginOrg=org};export const cooperativeMfaSatisfied=async()=>true",
        "@/lib/email":
          "export const emailTemplates={};export const sendEmail=async mail=>{globalThis.__adminFlow.emails.push(mail);return {success:!globalThis.__adminFlow.failSend}}",
      },
    );
    const post = (route, body) =>
      handlers[route](
        new Request("https://example.invalid", {
          method: "POST",
          body: JSON.stringify(body),
        }),
      );
    const data = {
      name: "Unity Cooperative",
      email: "owner@example.invalid",
      password: "Example!89",
      adminName: "Sample Manager",
      phone: "08012345678",
      address: "12 Test Street Kaduna",
      subscriptionPlan: "standard_annual",
    };
    assert.equal((await post("create", data)).status, 403);
    state.actor = { userId: actor };
    assert.equal(
      (await post("create", { ...data, subscriptionPlan: "bad" })).status,
      400,
    );
    const response = await post("create", data);
    const created = await response.json();
    assert.equal(response.status, 200, JSON.stringify(created));
    assert.equal(created.invitationEmailSent, true);
    assert.equal(
      created.portalAddress,
      "https://unity-cooperative.coovantaos.com.ng/login",
    );
    const mail = state.emails[0];
    assert.ok(
      mail.html.includes(
        "https://unity-cooperative.coovantaos.com.ng/auth/confirm?type=recovery",
      ),
    );
    assert.ok(mail.text.includes(created.cooperativeId));
    assert.ok(!JSON.stringify(mail).includes(data.password));
    assert.equal((await post("create", data)).status, 409);
    const org = (
      await db.query("select * from organizations where cooperative_id=$1", [
        created.cooperativeId,
      ])
    ).rows[0];
    assert.equal(org.subscription_status, "active");
    state.tenant = org;
    const login = await post("owner", {
      cooperativeId: created.cooperativeId,
      password: data.password,
    });
    assert.equal((await login.json()).redirectTo, "/auth/cooperative");
    assert.equal(state.loginOrg, org.id);
    state.failSend = true;
    const retry = await post("create", {
      ...data,
      email: "new@example.invalid",
      subscriptionPlan: "trial",
    });
    assert.equal((await retry.json()).invitationEmailSent, false);
    const wrong = { email: email.toUpperCase(), password: "bad" };
    assert.equal((await post("login", wrong)).status, 401);
    assert.equal(
      (await post("login", { email, password: "Example!86" })).status,
      200,
    );
    const mfa = { factorId: "factor", code: "000000" };
    assert.equal((await post("mfa", mfa)).status, 401);
    const lock = await post("mfa", mfa);
    assert.equal(lock.status, 429);
    for (const blocked of [
      lock,
      await post("login", { email, password: "Example!86" }),
      await post("mfa", mfa),
    ]) {
      assert.equal(blocked.status, 429);
      assert.equal(blocked.headers.get("retry-after"), null);
      assert.deepEqual(await blocked.json(), {
        code: "SIGN_IN_LOCKED",
        error: "Sign-in is temporarily unavailable. Please try again later.",
      });
    }
    assert.equal(state.mfaCalls, 2);
    assert.equal(state.passwordCalls, 3);
  } finally {
    await db.close();
    delete globalThis.__adminFlow;
    if (previousURL === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
    else process.env.NEXT_PUBLIC_SITE_URL = previousURL;
  }
});
