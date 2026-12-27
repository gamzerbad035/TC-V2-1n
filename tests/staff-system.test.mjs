import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { SignJWT } from "jose";
const root = new URL("../", import.meta.url).pathname;
async function bundle(entry, mocks = {}) {
  const r = await build({
    stdin: { contents: entry, resolveDir: root, loader: "ts" },
    bundle: true,
    write: false,
    platform: "node",
    format: "esm",
    tsconfig: root + "tsconfig.json",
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
  return import(
    "data:text/javascript;base64," +
      Buffer.from(r.outputFiles[0].text).toString("base64")
  );
}
test("all five staff roles have explicit grants; unknown roles and lower/expired plans fail closed", async () => {
  const p = await bundle("export * from './lib/staff-permissions'");
  assert.equal(Object.keys(p.STAFF_ROLES).length, 5);
  assert.equal(p.staffCan("loan_officer", "recommend"), true);
  assert.equal(p.staffCan("auditor", "recommend"), false);
  assert.equal(p.staffCan("account_officer", "loans"), false);
  assert.equal(p.staffCan("cashier", "audit"), false);
  assert.equal(p.staffCan("cashier", "transactions"), true);
  for (const role of ["owner", "super_admin", "constructor", "__proto__", ""])
    assert.equal(p.staffCan(role, "overview"), false);
  const org = {
    status: "active",
    subscription_plan: "standard_monthly",
    subscription_status: "active",
    subscription_end_date: "2099-01-01",
  };
  assert.equal(p.staffSubscriptionActive(org), true);
  for (const patch of [
    { subscription_plan: "basic_monthly" },
    { subscription_plan: "unknown" },
    { subscription_status: "expired" },
    { subscription_end_date: "bad" },
    { subscription_end_date: "2000-01-01" },
    { status: "suspended" },
  ])
    assert.equal(p.staffSubscriptionActive({ ...org, ...patch }), false);
  assert.equal(p.staffPlan("standard_annual").maxSeats, 5);
  assert.equal(p.staffPlan("premium_annual").maxSeats, null);
});
const dbMock = `export function createAdminClient(){return {from(table){const s=globalThis.__staffTest;const filters=[];const q={select(){return q},eq(k,v){filters.push([k,v]);s.filters.push([table,k,v]);return q},order(){return q},maybeSingle:async()=>({data:(s.tables[table]||[]).find(r=>filters.every(([k,v])=>r[k]===v))||null,error:s.dbError}),single:async()=>({data:(s.tables[table]||[]).find(r=>filters.every(([k,v])=>r[k]===v))||null,error:s.dbError}),then(resolve){return resolve({data:(s.tables[table]||[]).filter(r=>filters.every(([k,v])=>r[k]===v)),error:s.dbError})}};return q;}}}
export async function createClient(){const s=globalThis.__staffTest;return {auth:{getUser:async()=>({data:{user:s.user},error:s.authError}),getSession:async()=>({data:{session:s.native?{access_token:s.native}:null}}),mfa:{getAuthenticatorAssuranceLevel:async()=>({data:{currentLevel:s.aal},error:null})}}}}`;
test("staff grants require the native session, current tenant identity, active licence, unchanged access version and allocated seat", async () => {
  process.env.JWT_SECRET =
    "staff-test-secret-which-is-longer-than-32-characters";
  const s = {
    cookies: new Map(),
    filters: [],
    user: { id: "native-user", email_confirmed_at: "2026-01-01" },
    aal: "aal1",
    authError: null,
    dbError: null,
    tables: {
      organizations: [
        {
          id: "org-a",
          name: "Coop",
          slug: "coop",
          portal_subdomain: "unity",
          status: "active",
          subscription_plan: "standard_monthly",
          subscription_status: "active",
          subscription_end_date: "2099-01-01",
        },
      ],
      cooperative_users: [
        {
          id: "staff-a",
          organization_id: "org-a",
          user_id: "native-user",
          full_name: "Officer",
          email: "staff@example.invalid",
          role: "loan_officer",
          status: "active",
          permissions: { session_version: "v1" },
          is_primary_admin: false,
        },
      ],
      organization_admins: [
        { user_id: "owner", organization_id: "org-a", status: "active" },
      ],
    },
  };
  globalThis.__staffTest = s;
  try {
    s.native = await new SignJWT({ session_id: "session-a" })
      .setProtectedHeader({ alg: "HS256" })
      .sign(new TextEncoder().encode(process.env.JWT_SECRET));
    const m = await bundle("export * from './lib/staff-auth'", {
      "@/lib/supabase/server": dbMock,
      "next/headers": `export async function headers(){return new Headers({host:"unity.coovantaos.com.ng"})} export async function cookies(){const s=globalThis.__staffTest;return {get:n=>s.cookies.has(n)?{value:s.cookies.get(n)}:undefined,set:(n,v)=>s.cookies.set(n,v),delete:n=>s.cookies.delete(n)}}`,
    });
    const input = {
      staffDbId: "staff-a",
      staffUserId: "native-user",
      email: "staff@example.invalid",
      fullName: "Officer",
      role: "loan_officer",
      organizationId: "org-a",
      organizationName: "Coop",
      organizationSlug: "coop",
      nativeSessionId: "session-a",
      accessVersion: "v1",
    };
    await m.createStaffSession(input);
    assert.equal((await m.getStaffSession()).staffDbId, "staff-a");
    const row = s.tables.cooperative_users[0],
      org = s.tables.organizations[0];
    org.portal_subdomain = "elsewhere";
    assert.equal(await m.getStaffSession(), null, "a different cooperative cannot open the session");
    org.portal_subdomain = "unity";
    row.status = "suspended";
    assert.equal(await m.getStaffSession(), null);
    row.status = "active";
    row.permissions.session_version = "v2";
    assert.equal(await m.getStaffSession(), null);
    row.permissions.session_version = "v1";
    row.permissions.retired = true;
    assert.equal(await m.getStaffSession(), null);
    delete row.permissions.retired;
    row.user_id = "other";
    assert.equal(await m.getStaffSession(), null);
    row.user_id = "native-user";
    row.role = "auditor";
    assert.equal(await m.getStaffSession(), null);
    row.role = "loan_officer";
    s.user.id = "other";
    assert.equal(await m.getStaffSession(), null);
    s.user.id = "native-user";
    s.native = await new SignJWT({ session_id: "different" })
      .setProtectedHeader({ alg: "HS256" })
      .sign(new TextEncoder().encode(process.env.JWT_SECRET));
    assert.equal(await m.getStaffSession(), null);
    s.native = await new SignJWT({ session_id: "session-a" })
      .setProtectedHeader({ alg: "HS256" })
      .sign(new TextEncoder().encode(process.env.JWT_SECRET));
    s.user.factors = [{ status: "verified", factor_type: "totp" }];
    assert.ok(
      await m.getStaffSession(),
      "cooperative staff do not require a second factor",
    );
    s.aal = "aal2";
    assert.ok(await m.getStaffSession());
    org.subscription_plan = "basic_monthly";
    assert.equal(await m.getStaffSession(), null);
    org.subscription_plan = "standard_monthly";
    org.subscription_end_date = "2000-01-01";
    assert.equal(await m.getStaffSession(), null);
    org.subscription_end_date = "2099-01-01";
    s.tables.cooperative_users.unshift(
      ...Array.from({ length: 4 }, (_, i) => ({
        id: "earlier-" + i,
        organization_id: "org-a",
        user_id: "staff-" + i,
        status: "active",
        permissions: {},
      })),
    );
    assert.equal(await m.getStaffSession(), null);
    s.tables.cooperative_users.shift();
    assert.ok(await m.getStaffSession());
    s.dbError = { code: "PGRST000" };
    await assert.rejects(m.getStaffSession(), /temporarily unavailable/);
  } finally {
    delete globalThis.__staffTest;
  }
});
test("staff APIs deny forbidden roles before any workspace query, and legacy wallet debit paths cannot move money", async () => {
  const state = { role: "auditor", queries: 0 };
  globalThis.__staffGate = state;
  try {
    const mocks = {
      "@/lib/staff-auth": `export async function getStaffSession(){return globalThis.__staffGate.role?{role:globalThis.__staffGate.role,organizationId:'org'}:null}`,
      "next/server": `export const NextResponse={json:(b,o)=>Response.json(b,o)}`,
      "@/lib/staff-workspace": `export const staffSections=['overview','members','loans','transactions','audit','reports'];export async function staffWorkspace(){globalThis.__staffGate.queries++;return {rows:[],count:0}}`,
    };
    const { POST } = await bundle(
      "export {POST} from './app/api/staff/recommendations/route'",
      {
        ...mocks,
        "@/lib/supabase/server": `export const createAdminClient=()=>{throw Error('No DB access expected')}`,
        "@/lib/console/server": `export const requestMetadata=()=>({})`,
        "@/lib/auth-actions": `export const allowAuthRequest=async()=>true`,
      },
    );
    assert.equal(
      (
        await POST(
          new Request("http://localhost/api", { method: "POST", body: "{}" }),
        )
      ).status,
      403,
    );
    const { GET } = await bundle(
      "export {GET} from './app/api/staff/workspace/route'",
      mocks,
    );
    state.role = "cashier";
    assert.equal(
      (await GET(new Request("http://localhost/api?section=audit"))).status,
      403,
    );
    assert.equal(state.queries, 0);
    assert.equal(
      (await GET(new Request("http://localhost/api?section=transactions")))
        .status,
      200,
    );
    assert.equal(state.queries, 1);
    state.role = null;
    assert.equal(
      (await GET(new Request("http://localhost/api?section=overview"))).status,
      401,
    );
    for (const file of [
      "app/api/staff/process-repayment/[loanId]/route",
      "app/api/loans/[id]/disburse/route",
      "app/api/member/wallet/debit/route",
    ]) {
      const m = await bundle(`export {POST} from './${file}'`, mocks);
      assert.equal((await m.POST()).status, 401);
      state.role = "loan_officer";
      assert.equal((await m.POST()).status, 409);
      state.role = null;
    }
  } finally {
    delete globalThis.__staffGate;
  }
});

test("owner staff changes are tenant-scoped, owner-protected, validated and revoke access without trusting supplied permissions", async () => {
  const s = {
    actor: {
      userId: "owner",
      organizationId: "org-a",
      organization: {
        status: "active",
        subscription_plan: "standard_monthly",
        subscription_status: "active",
        subscription_end_date: "2099-01-01",
      },
    },
    tables: {
      cooperative_users: [
        {
          id: "staff-a",
          organization_id: "org-a",
          user_id: "native-a",
          status: "active",
          role: "loan_officer",
          permissions: { session_version: "old" },
        },
        {
          id: "other-staff",
          organization_id: "org-b",
          user_id: "native-b",
          status: "active",
          role: "auditor",
          permissions: {},
        },
      ],
      organization_admins: [],
    },
    changes: [],
    dbError: null,
  };
  globalThis.__ownerStaff = s;
  try {
    const mock = `export function createAdminClient(){const s=globalThis.__ownerStaff;return {from(table){let filters=[],changes;const result=()=>{const rows=(s.tables[table]||[]).filter(r=>filters.every(([key,value,op])=>op==='neq'?r[key]!==value:r[key]===value));if(changes){for(const row of rows)Object.assign(row,changes);s.changes.push({table,filters,changes})}return {data:rows[0]||null,error:s.dbError}};const q={select(){return q},eq(k,v){filters.push([k,v]);return q},neq(k,v){filters.push([k,v,'neq']);return q},update(value){changes=value;return q},maybeSingle:async()=>result(),single:async()=>result(),then:resolve=>resolve(result())};return q}}}`;
    const { PATCH, DELETE } = await bundle(
      "export * from './app/api/cooperative/staff/[id]/route'",
      {
        "next/server": `export const NextResponse={json:(b,o)=>Response.json(b,o)}`,
        "@/lib/staff-owner": `export async function staffOwner(){return globalThis.__ownerStaff.actor}`,
        "@/lib/staff-seats": `export async function staffSeatUsage(){return {allowedIds:['staff-a']}}`,
        "@/lib/supabase/server": mock,
        "@/lib/console/server": `export async function recordAdminEvent(){}`,
      },
    );
    const req = (body) =>
      new Request("http://localhost/api", {
        method: "PATCH",
        body: JSON.stringify(body),
      });
    const params = (id) => ({ params: Promise.resolve({ id }) });
    assert.equal(
      (await PATCH(req({ role: "super_admin" }), params("staff-a"))).status,
      400,
    );
    assert.equal(
      (await PATCH(req({ status: "active" }), params("other-staff"))).status,
      404,
    );
    assert.equal(s.changes.length, 0);
    let r = await PATCH(
      req({
        role: "auditor",
        organization_id: "org-b",
        permissions: { session_version: "forged" },
      }),
      params("staff-a"),
    );
    assert.equal(r.status, 200);
    const row = s.tables.cooperative_users[0];
    assert.equal(row.organization_id, "org-a");
    assert.equal(row.role, "auditor");
    assert.notEqual(row.permissions.session_version, "old");
    assert.notEqual(row.permissions.session_version, "forged");
    const prior = row.permissions.session_version;
    assert.equal(
      (
        await PATCH(
          req({ duties: ["loan_officer", "auditor"] }),
          params("staff-a"),
        )
      ).status,
      200,
    );
    assert.deepEqual(row.permissions.duties, ["loan_officer", "auditor"]);
    assert.notEqual(row.permissions.session_version, prior);
    assert.equal(
      (await PATCH(req({ duties: ["owner"] }), params("staff-a"))).status,
      400,
    );
    row.user_id = "owner";
    assert.equal(
      (await PATCH(req({ status: "suspended" }), params("staff-a"))).status,
      403,
    );
    row.user_id = "native-a";
    assert.equal((await DELETE(req({}), params("staff-a"))).status, 409);
    assert.equal(
      (await PATCH(req({ status: "suspended" }), params("staff-a"))).status,
      200,
    );
    assert.equal((await DELETE(req({}), params("staff-a"))).status, 200);
    assert.equal(row.permissions.retired, true);
    assert.equal(
      (await PATCH(req({ status: "active" }), params("staff-a"))).status,
      409,
    );
    s.actor = null;
    assert.equal(
      (await PATCH(req({ status: "active" }), params("staff-a"))).status,
      403,
    );
  } finally {
    delete globalThis.__ownerStaff;
  }
});

test("staff setup requires an explicit POST and valid one-time native verification; it does not create a staff grant", async () => {
  const s = { calls: 0, fail: false, cleared: 0 };
  globalThis.__staffSetup = s;
  try {
    const { POST } = await bundle(
      "export {POST} from './app/api/staff/setup/route'",
      {
        "next/server": `export const NextResponse={json:(b,o)=>Response.json(b,o)}`,
        "@/lib/staff-auth": `export async function clearStaffSession(){globalThis.__staffSetup.cleared++}`,
        "@/lib/auth-actions": `export const allowAuthRequest=async()=>true`,
        "@/lib/supabase/server": `export function createAdminClient(){throw Error("Unexpected tenant lookup for localhost fixture")};export async function createClient(){return {auth:{verifyOtp:async()=>{globalThis.__staffSetup.calls++;return {error:globalThis.__staffSetup.fail?{}:null}}}}}`,
      },
    );
    const req = (body) =>
      new Request("http://localhost/api", {
        method: "POST",
        body: JSON.stringify(body),
      });
    assert.equal(
      (await POST(req({ token_hash: "bad", type: "invite" }))).status,
      400,
    );
    assert.equal(s.calls, 0);
    assert.equal(
      (await POST(req({ token_hash: "x".repeat(64), type: "magiclink" })))
        .status,
      400,
    );
    assert.equal(s.calls, 0);
    let r = await POST(req({ token_hash: "x".repeat(64), type: "invite" }));
    assert.equal(r.status, 200);
    assert.equal(
      (await r.json()).redirectTo,
      "/auth/reset-password?portal=staff",
    );
    assert.equal(s.cleared, 1);
    s.fail = true;
    r = await POST(req({ token_hash: "x".repeat(64), type: "recovery" }));
    assert.equal(r.status, 400);
    assert.equal(s.cleared, 1);
  } finally {
    delete globalThis.__staffSetup;
  }
});

test("staff creation checks ownership, payload tenant and seats, reserves inactive access and fails closed when capacity changes", async () => {
  const s = {
    actor: {
      userId: "owner",
      organizationId: "org-a",
      organization: {
        status: "active",
        subscription_plan: "standard_monthly",
        subscription_status: "active",
        subscription_end_date: "2099-01-01",
      },
    },
    rows: [],
    deleted: [],
    activated: 0,
    delivered: 0,
    links: 0,
    seats: 0,
    over: false,
  };
  globalThis.__staffCreate = s;
  try {
    const { POST } = await bundle(
      "export {POST} from './app/api/cooperative/staff/route'",
      {
        "next/server": `export const NextResponse={json:(b,o)=>Response.json(b,o)}`,
        "@/lib/staff-owner": `export async function staffOwner(){return globalThis.__staffCreate.actor}export async function staffSeatUsage(){const s=globalThis.__staffCreate;s.seats++;return {used:s.over&&s.seats>1?6:1,limit:5,allowedIds:[]}}`,
        "@/lib/auth-actions": `export const allowAuthRequest=async()=>true`,
        "@/lib/staff-invitation": `export async function staffInvitationLink(){globalThis.__staffCreate.links++;return {userId:'native-staff',hash:'secret',type:'invite'}}export async function deliverStaffInvitation(){globalThis.__staffCreate.delivered++;return false}`,
        "@/lib/console/server": `export async function recordAdminEvent(){}`,
        "@/lib/supabase/server": `export function createAdminClient(){const s=globalThis.__staffCreate;return {from(table){let filters=[],inserted,changes,remove=false;const rows=()=>table==='cooperative_users'?s.rows.filter(r=>filters.every(([k,v])=>r[k]===v)):[];const finish=()=>{if(inserted){s.rows.push({...inserted,id:'new-staff'});return {data:s.rows.at(-1),error:null}}if(remove){s.deleted.push(filters);s.rows=s.rows.filter(r=>!rows().includes(r));return {data:null,error:null}}if(changes){for(const row of rows())Object.assign(row,changes);s.activated++;}return {data:rows()[0]||null,error:null}};const q={select(){return q},eq(k,v){filters.push([k,v]);return q},insert(r){inserted=r;return q},update(r){changes=r;return q},delete(){remove=true;return q},single:async()=>finish(),maybeSingle:async()=>finish(),then:resolve=>resolve(finish())};return q;}}}`,
      },
    );
    const req = (patch) =>
      new Request("http://localhost/api", {
        method: "POST",
        body: JSON.stringify({
          full_name: "Fixture Staff",
          email: "staff@example.invalid",
          role: "auditor",
          ...patch,
        }),
      });
    assert.equal((await POST(req({ organization_id: "org-b" }))).status, 400);
    assert.equal(s.links, 0);
    assert.equal((await POST(req({ role: "owner" }))).status, 400);
    assert.equal(s.links, 0);
    s.over = true;
    s.seats = 0;
    assert.equal((await POST(req({}))).status, 409);
    assert.equal(s.activated, 0);
    assert.equal(s.delivered, 0);
    assert.equal(s.rows.length, 0);
    assert.equal(s.deleted.length, 1);
    assert.ok(
      s.deleted[0].some(([k, v]) => k === "organization_id" && v === "org-a"),
    );
    s.over = false;
    s.seats = 0;
    const response = await POST(req({}));
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.equal(result.staff.status, "active");
    assert.equal(result.invitationSent, false);
    assert.equal(result.staff.permissions, undefined);
    assert.equal(result.staff.password, undefined);
    assert.equal(s.delivered, 1);
    const count = s.links;
    assert.equal((await POST(req({}))).status, 409);
    assert.equal(s.links, count);
    s.actor = null;
    assert.equal((await POST(req({}))).status, 403);
  } finally {
    delete globalThis.__staffCreate;
  }
});

test("legacy owner approval uses the atomic cooperative decision RPC and never trusts staff-supplied actor or tenant", async () => {
  const s = { actor: null, calls: [], alerts: [] };
  globalThis.__ownerLoan = s;
  try {
    const { POST } = await bundle(
      "export {POST} from './app/api/loans/[id]/approve/route'",
      {
        "next/server": `export const NextResponse={json:(b,o)=>Response.json(b,o)}`,
        "@/lib/staff-owner": `export async function staffOwner(){return globalThis.__ownerLoan.actor}`,
        "@/lib/console/server": `export async function recordAdminEvent(){}`,
        "@/lib/activity-sms": `export async function sendActivitySMS(input){globalThis.__ownerLoan.alerts.push(input)}`,
        "@/lib/supabase/server": `export function createAdminClient(){return {
          rpc:async(name,args)=>{globalThis.__ownerLoan.calls.push({name,args});return {data:{status:'approved',replayed:globalThis.__ownerLoan.calls.length>1},error:null}},
          from(table){const filters={};return {
            select(fields){this.fields=fields;return this},
            eq(k,v){filters[k]=v;return this},
            async maybeSingle(){
              return {data:table==="loans" && this.fields==="member_id,loan_amount" && filters.organization_id==="org-a" && filters.id==="loan-a" ? {member_id:"member-a",loan_amount:"12500"}:null}
            }
          }}
        }}`,
      },
    );
    const req = () =>
      new Request("http://localhost/api", {
        method: "POST",
        body: JSON.stringify({
          organizationId: "other",
          staffId: "forged",
          remarks: "Owner review notes",
        }),
      });
    const params = { params: Promise.resolve({ id: "loan-a" }) };
    assert.equal((await POST(req(), params)).status, 403);
    assert.equal(s.calls.length, 0);
    s.actor = {
      organizationId: "org-a",
      userId: "owner-a",
      organization: {
        subscription_status: "active",
        subscription_end_date: "2099-01-01",
      },
    };
    assert.equal((await POST(req(), params)).status, 200);
    assert.equal(s.calls[0].name, "decide_cooperative_loan");
    assert.equal(s.calls[0].args.p_org, "org-a");
    assert.equal(s.calls[0].args.p_actor, "owner-a");
    assert.equal(s.calls[0].args.p_action, "approve");
    assert.equal((await POST(req(), params)).status, 200);
    assert.deepEqual(s.alerts, [
      {
        org: "org-a",
        member: "member-a",
        amount: 12500,
        reference: "loan-a",
        event: "loan.approved",
      },
    ]);
    s.actor.organization.subscription_end_date = "2000-01-01";
    assert.equal((await POST(req(), params)).status, 403);
    assert.equal(s.calls.length, 2);
  } finally {
    delete globalThis.__ownerLoan;
  }
});

test("one staff seat combines approved duties without inheriting all primary role privileges", async () => {
  const p = await bundle("export * from './lib/staff-permissions'");
  const a = {
    role: "loan_officer",
    duties: ["assessment", "auditor", "support"],
  };
  for (const grant of [
    "members",
    "loans",
    "recommend",
    "audit",
    "support",
    "reports",
  ])
    assert.ok(p.staffCan(a, grant));
  assert.equal(p.staffCan(a, "decide_loans"), false);
  assert.equal(
    p.staffCan(
      { role: "loan_officer", duties: ["auditor", "loan_officer"] },
      "decide_loans",
    ),
    true,
  );
  assert.equal(
    p.staffCan({ role: "cashier", duties: ["support"] }, "transactions"),
    false,
  );
  assert.equal(
    p.staffCan({ role: "cashier", duties: ["admin"] }, "support"),
    false,
  );
  for (const invalid of [
    [],
    ["owner"],
    ["admin", "cashier"],
    ["support", "support"],
    ["__proto__"],
  ])
    assert.equal(p.validDuties(invalid), false);
});
