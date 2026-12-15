import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
const root = new URL("../", import.meta.url).pathname;
async function source(entry, mocks = {}) {
  mocks = {
    "@/lib/programme-mode": `export async function programmeMode(){return "live"}export async function programmeMetrics(db,org,rows){return rows}`,
    ...mocks,
  };
  const r = await build({
    stdin: { contents: entry, loader: "ts", resolveDir: root },
    bundle: true,
    write: false,
    platform: "node",
    format: "esm",
    tsconfig: root + "tsconfig.json",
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
  return import(
    "data:text/javascript;base64," +
      Buffer.from(r.outputFiles[0].text).toString("base64")
  );
}
function database(tables, fail) {
  const calls = [];
  return {
    calls,
    from(table) {
      const filters = [];
      let selection,
        first = 0,
        last = Infinity;
      const q = {
        select(s) {
          selection = s;
          return q;
        },
        eq(k, v) {
          filters.push(
            (r) => (k === "financial_mode" ? r[k] || "live" : r[k]) === v,
          );
          return q;
        },
        in(k, ids) {
          filters.push((r) => ids.includes(r[k]));
          return q;
        },
        order() {
          return q;
        },
        range(a, b) {
          first = a;
          last = b;
          return q;
        },
        then(resolve) {
          calls.push({ table, selection, first });
          if (selection.includes("("))
            return resolve({
              error: { code: "PGRST200", message: "No relationship" },
            });
          if (fail === table)
            return resolve({ error: { message: "database unavailable" } });
          resolve({
            data: (tables[table] || [])
              .filter((r) => filters.every((f) => f(r)))
              .slice(first, last + 1),
            error: null,
          });
        },
      };
      return q;
    },
  };
}
test("enrolment history supports tables without relationships, scopes details, preserves legacy rows and lets canonical enrolments win", async () => {
  const { cooperativeEnrollmentHistory: load } = await source(
    "export {cooperativeEnrollmentHistory} from './lib/savings-enrollment-history'",
  );
  const common = {
    organization_id: "own",
    created_at: "2026-10-19",
    member_id: "member",
    program_id: "program",
  };
  const db = database({
    member_program_enrollments: [
      {
        ...common,
        id: "current",
        enrollment_status: "active",
        auto_deduct_amount: 20,
        total_contributed: 200,
      },
    ],
    savings_program_enrollments: [
      {
        ...common,
        id: "old-duplicate",
        savings_program_id: "program",
        status: "paused",
      },
      {
        ...common,
        id: "legacy",
        member_id: "legacy-member",
        savings_program_id: "old-program",
        status: "paused",
        contribution_amount: "30",
        total_contributed: "60",
      },
      {
        ...common,
        id: "foreign",
        organization_id: "other",
        savings_program_id: "secret",
      },
    ],
    members: [
      { id: "member", organization_id: "own", full_name: "Current member" },
      {
        id: "legacy-member",
        organization_id: "other",
        full_name: "Other tenant private name",
      },
    ],
    savings_programs: [
      {
        id: "program",
        organization_id: "own",
        program_name: "Current savings",
      },
      {
        id: "old-program",
        organization_id: "own",
        program_name: "Archived savings",
        is_active: false,
      },
    ],
  });
  const rows = await load(db, "own");
  assert.equal(rows.length, 2);
  assert.equal(rows[0].id, "current");
  assert.equal(rows[0].status, "active");
  assert.equal(rows[0].members.full_name, "Current member");
  assert.equal(rows[1].savings_programs.name, "Archived savings");
  assert.equal(rows[1].contribution_amount, 30);
  assert.equal(rows[1].members.full_name, "Member record unavailable");
  assert.equal(
    JSON.stringify(rows).includes("Other tenant private name"),
    false,
  );
  assert.equal(
    db.calls.some((c) => c.selection.includes("(")),
    false,
  );
  assert.deepEqual(await load(database({}), "own"), []);
  for (const table of [
    "member_program_enrollments",
    "savings_program_enrollments",
    "members",
    "savings_programs",
  ])
    await assert.rejects(
      load(database({ member_program_enrollments: [common] }, table), "own"),
      /could not be loaded/,
    );
});
test("enrolment history retrieves subsequent pages and batches related records without truncating totals", async () => {
  const { cooperativeEnrollmentHistory: load } = await source(
    "export {cooperativeEnrollmentHistory} from './lib/savings-enrollment-history'",
  );
  const rows = Array.from({ length: 1001 }, (_, i) => ({
    id: String(i),
    organization_id: "own",
    member_id: "m" + i,
    program_id: "p",
    enrollment_status: "active",
  }));
  const db = database({ member_program_enrollments: rows });
  assert.equal((await load(db, "own")).length, 1001);
  assert.equal(
    db.calls.some(
      (c) => c.table === "member_program_enrollments" && c.first === 1000,
    ),
    true,
  );
  assert.equal(db.calls.filter((c) => c.table === "members").length, 6);
});
test("member programmes report canonical history failures and count deduplicated legacy enrolments", async () => {
  const state = { fail: false };
  globalThis.__historyMember = state;
  const { GET } = await source(
    "export {GET} from './app/api/member/savings-programs/route'",
    {
      "server-only":"",
      "next/server": "export const NextResponse={json:Response.json}",
      "@/lib/member-auth": `export const getMemberSession=async()=>({memberId:'member',organizationId:'own'})`,
      "@/lib/supabase/server": `export function createAdminClient(){const s=globalThis.__historyMember;return {from(table){const q={select(){return q},eq(){return q},order(){return q},single:async()=>({data:{organization_id:'own'}}),then(resolve){resolve(table==='member_program_enrollments'&&s.fail?{error:{message:'failure'}}:{data:table==='savings_programs'?[{id:'p'}]:table==='member_program_enrollments'?[]:[{savings_program_id:'p',status:'active'}]})}};return q}}}`,
    },
  );
  let r = await GET();
  assert.equal(r.status, 200);
  assert.equal((await r.json()).enrollmentCount, 1);
  state.fail = true;
  r = await GET();
  assert.equal(r.status, 503);
  delete globalThis.__historyMember;
});

test("subscription details avoid missing usage tables, reject foreign tenants and surface failed counts", async () => {
  const state = { fail: false };
  globalThis.__subscriptionLoad = state;
  const { GET } = await source(
    "export {GET} from './app/api/cooperative/subscription/route'",
    {
      "next/server": "export const NextResponse={json:Response.json}",
      "@/lib/console/server": `export const cooperativeActor=async()=>({organizationId:'own'})`,
      "@/lib/supabase/server": `export function createAdminClient(){const s=globalThis.__subscriptionLoad;return {from(table){if(table==='subscription_usage_tracking')throw Error('missing table');const q={select(){return q},eq(){return q},single:async()=>({data:{subscription_plan:'basic_monthly',subscription_status:'active'}}),then(resolve){resolve(s.fail?{error:{message:'unavailable'}}:{count:5})}};return q}}}`,
    },
  );
  let r = await GET(
    new Request("http://localhost/api/cooperative/subscription"),
  );
  assert.equal(r.status, 200);
  const body = await r.json();
  assert.equal(body.smsUsed, null);
  assert.equal(body.smsUsageAvailable, false);
  assert.equal(body.memberCount, 5);
  assert.equal(
    (
      await GET(
        new Request(
          "http://localhost/api/cooperative/subscription?organizationId=other",
        ),
      )
    ).status,
    403,
  );
  state.fail = true;
  assert.equal(
    (await GET(new Request("http://localhost/api/cooperative/subscription")))
      .status,
    503,
  );
  delete globalThis.__subscriptionLoad;
});
