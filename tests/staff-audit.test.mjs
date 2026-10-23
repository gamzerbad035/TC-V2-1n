import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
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
        name: "audit-mocks",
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

test("proposed database restrictions isolate native roles and tenants; applied assessment flow is atomic and replay-safe", async () => {
  const db = new PGlite();
  try {
    await db.exec(readFileSync(root + "tests/fixtures/schema.sql", "utf8"));
    await db.exec(readFileSync(root + "tests/fixtures/triggers.sql", "utf8"));
    for (const f of readdirSync(root + "supabase/migrations").sort())
      await db.exec(readFileSync(root + "supabase/migrations/" + f, "utf8"));
    await db.exec(
      readFileSync(
        root + "docs/sql/review-staff-access-boundaries.sql",
        "utf8",
      ),
    );
    const org = crypto.randomUUID(),
      other = crypto.randomUUID(),
      owner = crypto.randomUUID(),
      ownerB = crypto.randomUUID(),
      native = crypto.randomUUID(),
      platform = crypto.randomUUID(),
      staff = crypto.randomUUID(),
      member = crypto.randomUUID(),
      otherMember = crypto.randomUUID(),
      loan = crypto.randomUUID();
    for (const [id, email] of [
      [owner, "owner"],
      [ownerB, "other"],
      [native, "staff"],
      [platform, "platform"],
    ])
      await db.query("insert into auth.users(id,email)values($1,$2)", [
        id,
        email + "@example.invalid",
      ]);
    for (const [id, name] of [
      [org, "A"],
      [other, "B"],
    ])
      await db.query(
        "insert into organizations(id,name,email,slug,cooperative_id,status,subscription_plan,subscription_status,subscription_end_date)values($1,$2,$2,$2,$2,'active','standard_monthly','active','2099-01-01')",
        [id, name],
      );
    for (const [o, u] of [
      [org, owner],
      [other, ownerB],
    ])
      await db.query(
        "insert into organization_admins(organization_id,user_id,email,full_name,status)values($1,$2::uuid,$2::uuid::text,'Owner','active')",
        [o, u],
      );
    await db.query(
      "insert into super_admins(user_id,email,full_name,role,status)values($1,'platform@example.invalid','Platform','super_admin','active')",
      [platform],
    );
    await db.query(
      "insert into cooperative_users(id,organization_id,user_id,full_name,email,role,status,permissions)values($1,$2,$3,'Loan officer','staff@example.invalid','loan_officer','active','{\"session_version\":\"v1\"}')",
      [staff, org, native],
    );
    for (const [id, o] of [
      [member, org],
      [otherMember, other],
    ])
      await db.query(
        "insert into members(id,organization_id,member_id,email,full_name,status)values($1::uuid,$2,$1::uuid::text,$1::uuid::text,'Member','active')",
        [id, o],
      );
    await db.query(
      "insert into loans(id,organization_id,member_id,loan_amount,interest_rate,duration_months,total_amount,monthly_payment,balance,status,application_date)values($1,$2,$3,100000,12,12,112000,9333.33,112000,'pending',now())",
      [loan, org, member],
    );
    async function claims(id, aal = "aal1") {
      await db.exec("reset role");
      await db.query("select set_config('request.jwt.claims',$1,false)", [
        JSON.stringify({ sub: id, aal }),
      ]);
      await db.exec("set role authenticated");
    }
    await claims(native);
    for (const table of [
      "members",
      "loans",
      "transactions",
      "organizations",
      "organization_admins",
      "super_admins",
    ])
      assert.equal(
        (await db.query(`select count(*)::int n from ${table}`)).rows[0].n,
        0,
        table,
      );
    assert.equal(
      (await db.query("select count(*)::int n from cooperative_users")).rows[0]
        .n,
      1,
    );
    await assert.rejects(db.query("update cooperative_users set role='admin'"));
    await assert.rejects(
      db.query(
        "insert into super_admins(user_id,email,full_name)values($1,'fake','Fake')",
        [native],
      ),
    );
    await assert.rejects(db.query("update member_wallets set balance=1000000"));
    await assert.rejects(db.query("select * from staff_loan_assessments"));
    await claims(owner);
    assert.equal(
      (await db.query("select count(*)::int n from members")).rows[0].n,
      1,
    );
    assert.equal(
      (await db.query("select count(*)::int n from organizations")).rows[0].n,
      1,
    );
    assert.equal(
      (
        await db.query("select count(*)::int n from members where id=$1", [
          otherMember,
        ])
      ).rows[0].n,
      0,
    );
    await assert.rejects(
      db.query("update organizations set subscription_plan='premium_annual'"),
    );
    await db.exec("reset role");
    await db.query(
      "insert into auth.mfa_factors(user_id,status)values($1,'verified')",
      [owner],
    );
    await claims(owner);
    assert.equal(
      (await db.query("select count(*)::int n from members")).rows[0].n,
      0,
    );
    await claims(owner, "aal2");
    assert.equal(
      (await db.query("select count(*)::int n from members")).rows[0].n,
      1,
    );
    await claims(platform);
    assert.equal(
      (await db.query("select count(*)::int n from members")).rows[0].n,
      0,
    );
    await claims(platform, "aal2");
    assert.equal(
      (await db.query("select count(*)::int n from members")).rows[0].n,
      2,
    );
    await db.exec("reset role;set role anon");
    await assert.rejects(db.query("select * from members"));
    await assert.rejects(db.query("select * from organizations"));
    await db.exec("reset role");
    await db.query(
      "insert into member_wallets(member_id,organization_id,balance)values($1,$2,300)",
      [member, org],
    );
    await db.query(
      "insert into cooperative_wallets(organization_id,balance)values($1,1000)",
      [org],
    );
    const request = crypto.randomUUID();
    async function submit({
      id = request,
      o = org,
      s = staff,
      version = "v1",
      recommendation = "approve",
      notes = "Assessment notes for owner review",
    } = {}) {
      return (
        await db.query(
          "select submit_staff_loan_assessment($1,$2,$3,$4,$5,$6,$7,$8) result",
          [
            id,
            o,
            s,
            version,
            loan,
            recommendation,
            notes,
            { ip_source: "unavailable" },
          ],
        )
      ).rows[0].result;
    }
    assert.equal((await submit()).replayed, false);
    assert.equal((await submit()).replayed, true);
    await assert.rejects(submit({ notes: "Changed retry assessment" }));
    await assert.rejects(submit({ id: crypto.randomUUID(), o: other }));
    await assert.rejects(submit({ id: crypto.randomUUID(), version: "old" }));
    await db.query("update cooperative_users set role='auditor' where id=$1", [
      staff,
    ]);
    await assert.rejects(submit({ id: crypto.randomUUID() }));
    await db.query(
      "update cooperative_users set role='loan_officer',status='suspended' where id=$1",
      [staff],
    );
    await assert.rejects(submit({ id: crypto.randomUUID() }));
    await db.query("update cooperative_users set status='active' where id=$1", [
      staff,
    ]);
    await db.exec(
      "create function fail_assessment_audit()returns trigger language plpgsql as $$begin if new.event='staff.loan_recommendation' then raise exception 'Audit unavailable';end if;return new;end$$;create trigger fail_assessment before insert on admin_access_events for each row execute function fail_assessment_audit();",
    );
    const failed = crypto.randomUUID();
    await assert.rejects(submit({ id: failed }));
    assert.equal(
      (
        await db.query(
          "select count(*)::int n from staff_loan_assessments where id=$1",
          [failed],
        )
      ).rows[0].n,
      0,
    );
    await db.exec("drop trigger fail_assessment on admin_access_events");
    assert.equal(
      (await db.query("select count(*)::int n from staff_loan_assessments"))
        .rows[0].n,
      1,
    );
    assert.equal(
      (
        await db.query(
          "select count(*)::int n from admin_access_events where event='staff.loan_recommendation'",
        )
      ).rows[0].n,
      1,
    );
    await db.query(
      "select decide_cooperative_loan($1,$2,$3,'approve','Owner approved after assessment')",
      [org, loan, owner],
    );
    await assert.rejects(submit({ id: crypto.randomUUID() }));
    assert.equal((await submit()).replayed, true);
    assert.equal(
      Number(
        (
          await db.query(
            "select balance from member_wallets where member_id=$1",
            [member],
          )
        ).rows[0].balance,
      ),
      300,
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
    await db.exec("set role service_role");
    assert.equal(
      (await db.query("select count(*)::int n from staff_loan_assessments"))
        .rows[0].n,
      1,
    );
    await db.exec("reset role");
  } finally {
    await db.close();
  }
});

test("all role and section combinations are explicit and staff export paths require reporting permission", async () => {
  const { staffCan } = await bundle(
    'export {staffCan} from "./lib/staff-permissions"',
  );
  const expected = {
    admin: [
      "overview",
      "members",
      "loans",
      "recommend",
      "transactions",
      "audit",
      "reports",
      "support",
    ],
    loan_officer: ["overview", "members", "loans", "recommend"],
    auditor: [
      "overview",
      "members",
      "loans",
      "transactions",
      "audit",
      "reports",
    ],
    account_officer: ["overview", "members", "transactions", "reports"],
    cashier: ["overview", "members", "transactions"],
  };
  for (const [role, permissions] of Object.entries(expected))
    for (const permission of [
      "overview",
      "members",
      "loans",
      "recommend",
      "transactions",
      "audit",
      "reports",
      "support",
    ])
      assert.equal(
        staffCan(role, permission),
        permissions.includes(permission),
        role + ":" + permission,
      );
  const s = { role: "cashier", queries: 0, canExport: true };
  globalThis.__exportAudit = s;
  try {
    const { staffLegacyRead } = await bundle(
      'export {staffLegacyRead} from "./lib/staff-legacy-read"',
      {
        "@/lib/staff-access": `export async function staffAccess(){return {session:{role:globalThis.__exportAudit.role,organizationId:'org'}}}`,
        "@/lib/staff-workspace": `export async function staffWorkspace(){globalThis.__exportAudit.queries++;return {rows:[],canExport:globalThis.__exportAudit.canExport}}`,
        "next/server": `export class NextResponse extends Response{static json(b,o){return Response.json(b,o)}}`,
      },
    );
    assert.equal(
      (
        await staffLegacyRead(
          new Request("https://test.invalid"),
          "transactions",
          "transactions",
          true,
        )
      ).status,
      403,
    );
    assert.equal(s.queries, 0);
    s.role = "auditor";
    s.canExport = false;
    assert.equal(
      (
        await staffLegacyRead(
          new Request("https://test.invalid"),
          "audit",
          "history",
          true,
        )
      ).status,
      403,
    );
    s.canExport = true;
    assert.equal(
      (
        await staffLegacyRead(
          new Request("https://test.invalid"),
          "audit",
          "history",
          true,
        )
      ).status,
      200,
    );
    assert.equal(
      (
        await staffLegacyRead(
          new Request("https://test.invalid?orgId=foreign"),
          "audit",
          "history",
          false,
        )
      ).status,
      403,
    );
  } finally {
    delete globalThis.__exportAudit;
  }
});

test("staff financial records follow the selected ledger and payment desk cannot inspect cooperative payouts", async () => {
  const s = {
    filters: [],
    reads: [],
    entries: [
      {
        id: "entry",
        member_id: "member",
        amount: 100,
        provider_fee: 2,
        reference: "deposit",
        created_at: "2026-10-23T10:00:00Z",
      },
    ],
    operations: [
      {
        id: "op",
        member_id: null,
        kind: "payout",
        amount: 20,
        reference: "payout",
        status: "completed",
        created_at: "2026-10-23T11:00:00Z",
      },
    ],
  };
  globalThis.__staffFinance = s;
  try {
    const { staffTestLedger } = await bundle(
      'export {staffTestLedger} from "./lib/staff-finance"',
      {
        "@/lib/supabase/server": `export function createAdminClient(){return {from(table){const s=globalThis.__staffFinance;const rows=table==='test_wallet_entries'?s.entries:s.operations;const q={select(){return q},eq(k,v){s.filters.push([table,k,v]);return q},gte(k,v){s.filters.push([table,k,v]);return q},not(k,op,v){s.filters.push([table,k,op,v]);return q},order(){return q},range(){return q},then(resolve){s.reads.push(table);return resolve({data:rows,count:rows.length,error:null})}};return q}}}`,
      },
    );
    const cashier = await staffTestLedger("org", "cashier", "2026-10-01", 1);
    assert.equal(cashier.rows.length, 1);
    assert.equal(cashier.rows[0].amount, 98);
    assert.ok(
      s.filters.some(
        (x) =>
          x[0] === "test_wallet_entries" &&
          x[1] === "member_id" &&
          x[2] === "is",
      ),
    );
    assert.equal(s.reads.includes("test_wallet_operations"), false);
    const report = await staffTestLedger(
      "org",
      "account_officer",
      "2026-10-01",
      1,
    );
    assert.equal(report.rows.length, 2);
    assert.equal(report.rows[0].reference_number, "payout");
    assert.equal(report.count, 2);
    for (const f of s.filters.filter((x) => x[1] === "organization_id"))
      assert.equal(f[2], "org");
  } finally {
    delete globalThis.__staffFinance;
  }
});

test("assessment submission ignores forged actor and cooperative fields and preserves the retry identifier", async () => {
  const s = { args: null };
  globalThis.__assessmentApi = s;
  try {
    const { POST } = await bundle(
      'export {POST} from "./app/api/staff/recommendations/route"',
      {
        "@/lib/staff-access": `export async function staffAccess(){return {session:{staffDbId:'staff',organizationId:'org',accessVersion:'v2'}}}`,
        "@/lib/supabase/server": `export function createAdminClient(){return {rpc:async(name,args)=>{globalThis.__assessmentApi.args=args;return {data:{id:args.p_id,replayed:false}}}}}`,
        "@/lib/console/server": `export const requestMetadata=()=>({ip_source:'unavailable'})`,
        "@/lib/auth-actions": `export const allowAuthRequest=async()=>true`,
        "next/server": `export const NextResponse={json:(b,o)=>Response.json(b,o)}`,
      },
    );
    const requestId = crypto.randomUUID(),
      loanId = crypto.randomUUID();
    const response = await POST(
      new Request("https://example.invalid", {
        method: "POST",
        body: JSON.stringify({
          requestId,
          loanId,
          recommendation: "approve",
          notes: "Documented staff assessment",
          staffId: "forged",
          organizationId: "foreign",
        }),
      }),
    );
    assert.equal(response.status, 200);
    assert.equal(s.args.p_actor, undefined);
    assert.equal(s.args.p_org, "org");
    assert.equal(s.args.p_staff, "staff");
    assert.equal(s.args.p_version, "v2");
    assert.equal(s.args.p_id, requestId);
  } finally {
    delete globalThis.__assessmentApi;
  }
});
