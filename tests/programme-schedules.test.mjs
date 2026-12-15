import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { readFileSync, readdirSync, writeFileSync, unlinkSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
const root = new URL("../", import.meta.url).pathname;
async function bundle(entry, mocks = {}) {
  mocks = {
    "@/lib/member-action-password": `export async function confirmMemberActionPassword(){return null}`,
    ...mocks,
  };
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

test("programme savings use the active wallet ledger; scheduled deductions obey dates, consent, limits, replay and failure rules", async () => {
  const db = new PGlite();
  try {
    await db.exec(readFileSync(root + "tests/fixtures/schema.sql", "utf8"));
    await db.exec(readFileSync(root + "tests/fixtures/triggers.sql", "utf8"));
    for (const file of readdirSync(root + "supabase/migrations").sort())
      await db.exec(readFileSync(root + "supabase/migrations/" + file, "utf8"));
    const org = crypto.randomUUID(),
      other = crypto.randomUUID(),
      member = crypto.randomUUID(),
      owner = crypto.randomUUID(),
      program = crypto.randomUUID();
    await db.query(
      `insert into organizations(id,name,email,cooperative_id,slug,status,subscription_plan,subscription_status,subscription_end_date)values($1,'Coop','coop@example.invalid','COOP-SCHEDULE','schedule','active','standard_monthly','active',now()+interval '10 years'),($2,'Other','other@example.invalid','OTHER-SCHEDULE','other-schedule','active','standard_monthly','active',now()+interval '10 years')`,
      [org, other],
    );
    await db.query(
      `insert into auth.users(id,email)values($1,'owner@example.invalid')`,
      [owner],
    );
    await db.query(
      `insert into organization_admins(organization_id,user_id,full_name,email,status)values($1,$2,'Owner','owner@example.invalid','active')`,
      [org, owner],
    );
    await db.query(
      `insert into members(id,organization_id,member_id,full_name,email,status,email_verified)values($1,$2,'MEM-SCHEDULE','Member','member@example.invalid','active',true)`,
      [member, org],
    );
    await db.query(
      `insert into member_wallets(member_id,organization_id,balance)values($1,$2,0)`,
      [member, org],
    );
    await db.query(
      `insert into paystack_settings(organization_id,public_key,secret_key,is_enabled)values($1,'pk_test_fixture','sk_test_fixture',true)`,
      [org],
    );
    await db.query(
      `insert into test_wallet_entries(organization_id,member_id,intent_id,reference,provider_id,amount,provider_fee)values($1,$2,$3,'schedule-funding','schedule-provider',1000,10)`,
      [org, member, crypto.randomUUID()],
    );
    await db.query(
      `insert into savings_programs(id,organization_id,program_name,program_type,minimum_contribution,maximum_contribution,is_active,enrollment_open,auto_deduct_enabled,contribution_frequency,lock_in_period_days)values($1,$2,'Cooperative goal','flexible',10,500,true,true,true,'flexible',0)`,
      [program, org],
    );
    await assert.rejects(
      db.query("select enroll_cooperative_program($1,$2,$3,1,1)", [
        member,
        org,
        program,
      ]),
      /minimum first contribution/,
    );
    const wallet = async () =>
      Number(
        (
          await db.query(
            `select test_wallet_summary($1,$2)->>'balance' balance`,
            [org, member],
          )
        ).rows[0].balance,
      );
    const enroll = async (amt = 150, tenant = org) =>
      (
        await db.query(
          "select enroll_cooperative_program($1,$2,$3,$4,500) result",
          [member, tenant, program, amt],
        )
      ).rows[0].result;
    let e = (await enroll()).enrollment;
    assert.equal(e.financial_mode, "test");
    assert.equal(await wallet(), 840);
    assert.equal((await enroll()).replayed, true);
    assert.equal(await wallet(), 840);
    const key = crypto.randomUUID();
    const contribute = async (amount = 100, k = key) =>
      db.query(`select contribute_member_program($1,$2,$3,$4,$5,$6)`, [
        member,
        org,
        e.id,
        program,
        amount,
        k,
      ]);
    await contribute();
    await contribute();
    assert.equal(await wallet(), 740);
    await assert.rejects(contribute(101), /reference already used/);
    await assert.rejects(enroll(150, other), /Active member/);
    assert.equal(
      Number(
        (
          await db.query(
            "select balance from member_wallets where member_id=$1",
            [member],
          )
        ).rows[0].balance,
      ),
      0,
    );
    await db.query(
      `update paystack_settings set secret_key='sk_live_fixture',public_key='pk_live_fixture'where organization_id=$1`,
      [org],
    );
    await assert.rejects(enroll(), /Insufficient member wallet/);
    await db.query("update member_wallets set balance=500 where member_id=$1", [
      member,
    ]);
    await enroll(100);
    assert.equal(await wallet(), 740);
    await db.query(
      `update paystack_settings set secret_key='sk_test_fixture',public_key='pk_test_fixture'where organization_id=$1`,
      [org],
    );
    await assert.rejects(
      db.query(
        "update savings_programs set lock_in_period_days=999 where id=$1",
        [program],
      ),
      /Members have joined/,
    );
    await db.query(
      "update member_program_enrollments set maturity_date=current_date+10 where id=$1",
      [e.id],
    );
    await assert.rejects(
      db.query(
        "select request_programme_release($1,$2,$3,50,'Member requests release')",
        [org, member, e.id],
      ),
      /still locked/,
    );
    await db.query(
      "update member_program_enrollments set maturity_date=null where id=$1",
      [e.id],
    );
    const request = (
      await db.query(
        `select request_programme_release($1,$2,$3,50,'Member requests release')result`,
        [org, member, e.id],
      )
    ).rows[0].result.request;
    await db.query(
      `select review_cooperative_savings_request($1,$2,$3,'approve','Member confirmed')`,
      [request.id, org, owner],
    );
    await db.query(
      `select review_cooperative_savings_request($1,$2,$3,'approve','Member confirmed')`,
      [request.id, org, owner],
    );
    assert.equal(await wallet(), 790);
    const today = (
      await db.query(
        `select (now()at time zone 'Africa/Lagos')::date::text as d`,
      )
    ).rows[0].d;
    const configure = async (
      kind,
      target,
      amount = 50,
      frequency = "daily",
      start = today,
      consent = true,
    ) =>
      (
        await db.query(
          `select configure_savings_schedule($1,$2,$3,$4,$5,$6,$7,null,$8)result`,
          [org, member, kind, target, amount, frequency, start, consent],
        )
      ).rows[0].result;
    await assert.rejects(
      configure("programme", e.id, 50, "daily", today, false),
      /consent/,
    );
    const schedule = await configure("programme", e.id);
    const run = async (id, day = today) =>
      (
        await db.query("select process_savings_schedule($1,$2)result", [
          id,
          day,
        ])
      ).rows[0].result;
    assert.equal((await run(schedule.id)).status, "completed");
    assert.equal(await wallet(), 740);
    assert.equal(await run(schedule.id), null);
    assert.equal(await wallet(), 740);
    const tomorrow = (await db.query("select ($1::date+1)::text as d", [today]))
      .rows[0].d;
    assert.equal((await run(schedule.id, tomorrow)).status, "completed");
    assert.equal(await wallet(), 690);
    await db.query(
      "update member_program_enrollments set target_amount=315 where id=$1",
      [e.id],
    );
    const day2 = (await db.query("select ($1::date+2)::text as d", [today]))
      .rows[0].d;
    assert.equal(Number((await run(schedule.id, day2)).amount), 15);
    assert.equal(
      (
        await db.query("select status from savings_schedules where id=$1", [
          schedule.id,
        ])
      ).rows[0].status,
      "completed",
    );
    const goal = crypto.randomUUID();
    await db.query(
      `insert into savings_plans(id,organization_id,member_id,plan_name,target_amount,current_amount,status)values($1,$2,$3,'Automatic goal',10000,0,'active')`,
      [goal, org, member],
    );
    const skipped = await configure("goal", goal, 9999);
    const before = await wallet();
    const missed = await run(skipped.id);
    assert.equal(missed.status, "skipped");
    assert.equal(missed.reason, "insufficient_wallet_balance");
    assert.equal(await wallet(), before);
    assert.equal(await run(skipped.id), null);
    assert.equal(
      (
        await db.query(
          `select count(*)::int n from savings_schedule_events where schedule_id=$1 and event='member.authorized'`,
          [skipped.id],
        )
      ).rows[0].n,
      1,
    );
    assert.equal(
      (
        await db.query("select pause_savings_schedule($1,$2,$3) result", [
          other,
          member,
          skipped.id,
        ])
      ).rows[0].result,
      false,
    );
    assert.equal(
      (
        await db.query("select pause_savings_schedule($1,$2,$3) result", [
          org,
          member,
          skipped.id,
        ])
      ).rows[0].result,
      true,
    );
    const crashGoal = crypto.randomUUID();
    await db.query(
      `insert into savings_plans(id,organization_id,member_id,plan_name,target_amount,current_amount,status)values($1,$2,$3,'Crash-safe goal',10000,0,'active')`,
      [crashGoal, org, member],
    );
    const crash = await configure("goal", crashGoal, 20);
    await db.exec(
      `create function fail_schedule_notice_fixture()returns trigger language plpgsql as $$begin raise exception 'fixture notification outage';end$$;create trigger fail_schedule_notice_fixture before insert on notifications for each row execute function fail_schedule_notice_fixture();`,
    );
    await assert.rejects(run(crash.id), /fixture notification outage/);
    assert.equal(await wallet(), before);
    await db.exec("drop trigger fail_schedule_notice_fixture on notifications");
    assert.equal((await run(crash.id)).status, "completed");
    assert.equal(await wallet(), before - 20);
    const nextday = (
      await db.query(
        "select next_run_date::text as d from savings_schedules where id=$1",
        [crash.id],
      )
    ).rows[0].d;
    await db.query(
      `update paystack_settings set secret_key='sk_live_fixture'where organization_id=$1`,
      [org],
    );
    await run(crash.id, nextday);
    assert.equal(
      (
        await db.query(
          "select last_result from savings_schedules where id=$1",
          [crash.id],
        )
      ).rows[0].last_result,
      "payment_mode_changed",
    );
    assert.equal(await wallet(), before - 20);
    for (const [anchor, frequency, after, expected] of [
      ["2028-01-31", "monthly", "2028-01-31", "2028-02-29"],
      ["2028-01-31", "monthly", "2028-02-29", "2028-03-31"],
      ["2026-01-31", "monthly", "2026-01-31", "2026-02-28"],
      ["2026-01-01", "weekly", "2026-01-10", "2026-01-15"],
      ["2026-01-01", "daily", "2026-01-10", "2026-01-11"],
    ])
      assert.equal(
        (
          await db.query("select next_savings_date($1,$2,$3)::text d", [
            anchor,
            frequency,
            after,
          ])
        ).rows[0].d,
        expected,
      );
    for (const role of ["anon", "authenticated"]) {
      const p = (
        await db.query(
          `select has_table_privilege($1,'savings_schedules','update') write,has_function_privilege($1,'run_due_savings_schedules(integer)','execute') call`,
          [role],
        )
      ).rows[0];
      assert.equal(p.write, false);
      assert.equal(p.call, false);
    }
  } finally {
    await db.close();
  }
});

test("savings scheduler rejects missing/incorrect authorization and alerts administrators of completed and skipped deductions", async () => {
  const s = (globalThis.__savingsJob = { calls: 0, alerts: [] });
  const { GET } = await bundle(
    'export {GET} from "./app/api/cron/process-savings/route";',
    {
      "next/server": `export const NextResponse={json:(body,init)=>Response.json(body,init)}`,
      "@/lib/supabase/server": `export function createAdminClient(){return {async rpc(name,args){globalThis.__savingsJob.calls++;return {data:{scanned:2,items:[{id:'attempt1',status:'completed',organization_id:'org',member_id:'member',kind:'programme',mode:'test',amount:'50.25'},{id:'attempt2',status:'skipped',member_id:'member',organization_id:'org',kind:'goal',mode:'test',amount:'50.25'}]}}}}}`,
      "@/lib/activity-sms": `export async function sendActivitySMS(input){globalThis.__savingsJob.alerts.push(input)}`,
    },
  );
  delete process.env.CRON_SECRET;
  assert.equal(
    (
      await GET(
        new Request("https://example.invalid/api/cron/process-savings", {
          headers: { authorization: "Bearer undefined" },
        }),
      )
    ).status,
    401,
  );
  assert.equal(s.calls, 0);
  process.env.CRON_SECRET = "fixture-savings-job";
  assert.equal(
    (
      await GET(
        new Request("https://example.invalid/api/cron/process-savings", {
          headers: { authorization: "Bearer wrong" },
        }),
      )
    ).status,
    401,
  );
  const r = await GET(
    new Request("https://example.invalid/api/cron/process-savings", {
      headers: { authorization: "Bearer fixture-savings-job" },
    }),
  );
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { success: true, completed: 1, skipped: 1 });
  assert.equal(s.alerts.length, 2);
  assert.equal(s.alerts[1].event, "savings.schedule_failed");
  assert.equal(s.alerts[0].amount, 50.25);
  assert.equal(s.alerts[0].reference, "attempt1");
  delete globalThis.__savingsJob;
});

test("members must authorize their own schedules; forged identities cannot change ownership and pause is tenant scoped", async () => {
  const s = (globalThis.__scheduleAPI = {
    member: { memberId: "member", organizationId: "org" },
    calls: [],
  });
  const { POST } = await bundle(
    'export {POST} from "./app/api/member/savings-schedules/route";',
    {
      "next/server": `export const NextResponse={json:(body,init)=>Response.json(body,init)}`,
      "@/lib/member-auth": `export async function getMemberSession(){return globalThis.__scheduleAPI.member}`,
      "@/lib/cooperative-wallet": `export async function walletMode(){return 'test'}`,
      "@/lib/supabase/server": `export function createAdminClient(){return {async rpc(name,args){globalThis.__scheduleAPI.calls.push({name,args});return {data:name==='pause_savings_schedule'?true:{status:'active'}}}}}`,
    },
  );
  const b = {
    kind: "goal",
    target: crypto.randomUUID(),
    amount: 10,
    frequency: "weekly",
    start: "2030-01-01",
    end: "2030-12-31",
    consent: true,
    memberId: "forged",
    organizationId: "forged",
  };
  const req = (body) =>
    new Request("https://example.invalid/api/member/savings-schedules", {
      method: "POST",
      body: JSON.stringify(body),
    });
  assert.equal((await POST(req({ ...b, consent: false }))).status, 400);
  assert.equal(s.calls.length, 0);
  assert.equal((await POST(req(b))).status, 200);
  assert.equal(s.calls[0].args.p_member, "member");
  assert.equal(s.calls[0].args.p_org, "org");
  assert.equal(
    (
      await POST(
        req({ action: "pause", id: crypto.randomUUID(), memberId: "forged" }),
      )
    ).status,
    200,
  );
  assert.equal(s.calls[1].args.p_member, "member");
  assert.equal(s.calls[1].args.p_org, "org");
  s.member = null;
  assert.equal((await POST(req(b))).status, 401);
  delete globalThis.__scheduleAPI;
});

test("programme dates use Lagos calendar boundaries and reject invalid windows or unsupported automatic frequencies", async () => {
  const { programmeTerms, programmeDate } = await bundle(
    'export * from "./lib/programme-terms";',
  );
  const d = programmeTerms({
    enrollment_start_date: "2030-01-01",
    enrollment_end_date: "2030-01-31",
    maturity_date: "2030-02-28",
    auto_deduct_enabled: true,
    contribution_frequency: "monthly",
  });
  assert.equal(d.enrollment_start_date, "2030-01-01T00:00:00+01:00");
  assert.equal(d.enrollment_end_date, "2030-01-31T23:59:59.999+01:00");
  assert.equal(programmeDate("2026-10-24T23:30:00Z"), "2026-10-25");
  assert.throws(() =>
    programmeTerms({
      enrollment_start_date: "2030-02-01",
      enrollment_end_date: "2030-01-01",
    }),
  );
  assert.throws(() => programmeTerms({ maturity_date: "2030-02-30" }));
  assert.throws(() =>
    programmeTerms({
      auto_deduct_enabled: true,
      contribution_frequency: "quarterly",
    }),
  );
  assert.throws(() =>
    programmeTerms({ minimum_contribution: 100, maximum_contribution: 50 }),
  );
});

test("savings programme terms separate the group target from member limits and preserve private drafts", async () => {
  const { programmeInput, programmeStatus, releaseTime } = await bundle(
    'export * from "./lib/programme-terms";',
  );
  const base = {
    program_name: "School fees",
    minimum_contribution: 500,
    maximum_contribution: 2000,
  };
  const p = programmeInput({
    ...base,
    draft: true,
    total_contributions_actual: 100,
  });
  assert.equal(programmeStatus(p), "Draft");
  assert.equal(p.total_contributions_target, null);
  assert.equal(p.total_contributions_actual, undefined);
  assert.throws(() => programmeInput({ ...base, program_type: "target" }));
  assert.throws(() => programmeInput({ ...base, program_type: "fixed" }));
  assert.equal(
    programmeInput({
      ...base,
      program_type: "target",
      total_contributions_target: 50000,
    }).total_contributions_target,
    50000,
  );
  assert.equal(
    releaseTime("2030-01-01T12:00:00Z", 30, "2030-01-10"),
    Date.parse("2030-01-31T12:00:00Z"),
  );
});
