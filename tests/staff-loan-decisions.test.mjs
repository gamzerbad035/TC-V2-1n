import { test } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { build } from "esbuild";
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
test("staff credit decisions validate allocation/role/version, are atomic and replay-safe, attribute history, notify the next stage and never move money", async () => {
  const db = new PGlite();
  try {
    await db.exec(readFileSync(root + "tests/fixtures/schema.sql", "utf8"));
    await db.exec(readFileSync(root + "tests/fixtures/triggers.sql", "utf8"));
    for (const file of readdirSync(root + "supabase/migrations").sort())
      await db.exec(readFileSync(root + "supabase/migrations/" + file, "utf8"));
    const org = crypto.randomUUID(),
      owner = crypto.randomUUID(),
      native = crypto.randomUUID(),
      staff = crypto.randomUUID(),
      member = crypto.randomUUID();
    for (const id of [owner, native])
      await db.query("insert into auth.users(id,email)values($1,$2)", [
        id,
        id + "@example.invalid",
      ]);
    await db.query(
      "insert into organizations(id,name,email,slug,cooperative_id,status,subscription_plan,subscription_status,subscription_end_date)values($1::uuid,'Coop','coop@example.invalid',$1::uuid::text,$1::uuid::text,'active','standard_monthly','active','2099-01-01')",
      [org],
    );
    await db.query(
      "insert into organization_admins(organization_id,user_id,email,full_name,status)values($1,$2,'owner@example.invalid','Owner','active')",
      [org, owner],
    );
    await db.query(
      "insert into cooperative_users(id,organization_id,user_id,full_name,email,role,status,permissions)values($1,$2,$3,'Loan Officer','officer@example.invalid','loan_officer','active','{\"session_version\":\"v1\"}')",
      [staff, org, native],
    );
    await db.query(
      "insert into members(id,organization_id,member_id,email,full_name,status)values($1,$2,'MEMTEST','member@example.invalid','Member','active')",
      [member, org],
    );
    await db.query(
      "insert into cooperative_wallets(organization_id,balance)values($1,1000)",
      [org],
    );
    await db.query(
      "insert into member_wallets(member_id,organization_id,balance)values($1,$2,0)",
      [member, org],
    );
    async function newLoan() {
      const loan = crypto.randomUUID();
      await db.query(
        "insert into loans(id,organization_id,member_id,loan_amount,interest_rate,duration_months,total_amount,monthly_payment,balance,status,application_date)values($1,$2,$3,100,12,12,112,9.33,112,'pending',now())",
        [loan, org, member],
      );
      const row = (
        await db.query("select updated_at from loans where id=$1", [loan])
      ).rows[0];
      return { loan, date: row.updated_at };
    }
    const first = await newLoan(),
      key = crypto.randomUUID();
    const decide = (
      target = first,
      request = key,
      action = "approve",
      notes = "Verified application and affordability.",
      version = "v1",
      scope = org,
    ) =>
      db.query(
        "select decide_staff_loan($1,$2,$3,$4,$5,$6,$7,$8,'{}') result",
        [
          request,
          scope,
          staff,
          version,
          target.loan,
          action,
          notes,
          target.date,
        ],
      );
    for (const role of ["auditor", "account_officer", "cashier"]) {
      await db.query("update cooperative_users set role=$1 where id=$2", [
        role,
        staff,
      ]);
      await assert.rejects(() => decide(), /Staff access changed/);
    }
    await db.query(
      "update cooperative_users set role='loan_officer' where id=$1",
      [staff],
    );
    await assert.rejects(
      () =>
        decide(
          first,
          key,
          "approve",
          "Verified application and affordability.",
          "stale",
        ),
      /Staff access changed/,
    );
    await assert.rejects(
      () => decide({ ...first, date: "2000-01-01" }),
      /details changed/,
    );
    await assert.rejects(
      () =>
        decide(
          first,
          key,
          "approve",
          "Verified application and affordability.",
          "v1",
          crypto.randomUUID(),
        ),
      /subscription required/,
    );
    const reserves = [];
    for (let i = 0; i < 4; i++) {
      const id = crypto.randomUUID();
      reserves.push(id);
      await db.query(
        "insert into cooperative_users(id,organization_id,full_name,email,role,status,created_at)values($1::uuid,$2,'Reserved',$1::uuid::text,'cashier','inactive','2000-01-01')",
        [id, org],
      );
    }
    await assert.rejects(() => decide(), /seat is outside/);
    await db.query("delete from cooperative_users where id=any($1::uuid[])", [
      reserves,
    ]);
    assert.equal((await decide()).rows[0].result.status, "approved");
    assert.equal((await decide()).rows[0].result.replayed, true);
    await assert.rejects(
      () => decide(first, key, "approve", "Different review notes"),
      /retry does not match/,
    );
    await assert.rejects(
      () =>
        decide(
          first,
          crypto.randomUUID(),
          "reject",
          "Application declined after review.",
        ),
      /already been reviewed/,
    );
    const history = (
      await db.query(
        "select changed_by_name,changed_by_type,metadata from loan_status_history where loan_id=$1 order by created_at desc limit 1",
        [first.loan],
      )
    ).rows[0];
    assert.equal(history.changed_by_name, "Loan Officer");
    assert.equal(history.changed_by_type, "staff");
    assert.equal(history.metadata.source, "staff_loan_decision");
    assert.equal(
      (
        await db.query("select reviewed_by from loans where id=$1", [
          first.loan,
        ])
      ).rows[0].reviewed_by,
      staff,
    );
    assert.equal(
      Number(
        (
          await db.query(
            "select balance from cooperative_wallets where organization_id=$1",
            [org],
          )
        ).rows[0].balance,
      ),
      1000,
    );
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
    assert.equal(
      (await db.query("select count(*)::int n from staff_loan_decisions"))
        .rows[0].n,
      1,
    );
    assert.equal(
      (
        await db.query(
          "select count(*)::int n from notifications where related_entity_id=$1",
          [first.loan],
        )
      ).rows[0].n,
      2,
    );
    const second = await newLoan();
    await db.query("update cooperative_users set role='admin' where id=$1", [
      staff,
    ]);
    assert.equal(
      (
        await decide(
          second,
          crypto.randomUUID(),
          "reject",
          "Insufficient affordability evidence.",
        )
      ).rows[0].result.status,
      "rejected",
    );
    const third = await newLoan();
    await db.exec(
      "create function fail_staff_decision_audit()returns trigger language plpgsql as $$begin if new.event='staff.loan_approve' then raise exception 'Audit unavailable';end if;return new;end$$;create trigger fail_staff_decision before insert on admin_access_events for each row execute function fail_staff_decision_audit();",
    );
    const failKey = crypto.randomUUID();
    await assert.rejects(() => decide(third, failKey), /Audit unavailable/);
    assert.equal(
      (await db.query("select status from loans where id=$1", [third.loan]))
        .rows[0].status,
      "pending",
    );
    assert.equal(
      (
        await db.query(
          "select count(*)::int n from staff_loan_decisions where id=$1",
          [failKey],
        )
      ).rows[0].n,
      0,
    );
    for (const role of ["anon", "authenticated"]) {
      assert.equal(
        (
          await db.query(
            `select has_table_privilege('${role}','staff_loan_decisions','SELECT,INSERT,UPDATE,DELETE') allowed`,
          )
        ).rows[0].allowed,
        false,
      );
      assert.equal(
        (
          await db.query(
            `select has_function_privilege('${role}','decide_staff_loan(uuid,uuid,uuid,text,uuid,text,text,timestamptz,jsonb)','EXECUTE') allowed`,
          )
        ).rows[0].allowed,
        false,
      );
    }
  } finally {
    await db.close();
  }
});
test("staff decision API derives the actor from the session and rejects read-only roles and unconfirmed or stale reviews before mutation", async () => {
  const state = (globalThis.__staffDecision = {
    role: "loan_officer",
    calls: [],
    limited: false,
  });
  const org = crypto.randomUUID(),
    staff = crypto.randomUUID(),
    loan = crypto.randomUUID();
  const { POST } = await bundle(
    `export {POST} from './app/api/staff/loan-decisions/route'`,
    {
      "next/server": `export const NextResponse={json:(b,o)=>Response.json(b,o)}`,
      "@/lib/staff-access": `export async function staffAccess(permission){const role=globalThis.__staffDecision.role;return ['loan_officer','admin'].includes(role)?{session:{organizationId:'${org}',staffDbId:'${staff}',accessVersion:'version'}}:{denied:Response.json({error:'Forbidden'},{status:403})}}`,
      "@/lib/supabase/server": `export function createAdminClient(){return {async rpc(name,args){globalThis.__staffDecision.calls.push({name,args});return {data:{success:true,status:'approved'}}}}}`,
      "@/lib/console/server": `export function requestMetadata(){return {ip_source:'unavailable'}}`,
      "@/lib/auth-actions": `export async function allowAuthRequest(){return !globalThis.__staffDecision.limited}`,
      "@/lib/activity-sms": `export async function sendActivityNotification(){}`,
    },
  );
  const body = {
    requestId: crypto.randomUUID(),
    loanId: loan,
    action: "approve",
    notes: "Reviewed eligibility and affordability.",
    expectedUpdatedAt: new Date().toISOString(),
    confirmed: true,
    organizationId: crypto.randomUUID(),
    staffId: crypto.randomUUID(),
  };
  const req = (b) =>
    new Request("https://example.invalid", {
      method: "POST",
      body: JSON.stringify(b),
    });
  for (const role of ["auditor", "account_officer", "cashier"]) {
    state.role = role;
    assert.equal((await POST(req(body))).status, 403);
  }
  state.role = "loan_officer";
  assert.equal((await POST(req({ ...body, confirmed: false }))).status, 400);
  assert.equal(
    (await POST(req({ ...body, expectedUpdatedAt: "" }))).status,
    400,
  );
  state.limited = true;
  assert.equal((await POST(req(body))).status, 429);
  state.limited = false;
  assert.equal(state.calls.length, 0);
  assert.equal((await POST(req(body))).status, 200);
  assert.equal(state.calls[0].args.p_staff, staff);
  assert.equal(state.calls[0].args.p_org, org);
  assert.equal(state.calls[0].args.p_version, "version");
});
