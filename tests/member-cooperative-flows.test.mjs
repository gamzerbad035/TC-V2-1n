import { test } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { build } from "esbuild";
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
test("member savings conserve funds, prevent replay and overspend, respect locks and reservations, and roll back ledger failures", async () => {
  const db = new PGlite();
  try {
    await db.exec(readFileSync(root + "tests/fixtures/schema.sql", "utf8"));
    await db.exec(
      readFileSync(
        root +
          "supabase/migrations/20261018175729_cooperative_wallet_integrity.sql",
        "utf8",
      ),
    );
    await db.exec(
      readFileSync(
        root +
          "supabase/migrations/20261020082622_member_cooperative_flow_integrity.sql",
        "utf8",
      ),
    );
    const org = crypto.randomUUID(),
      member = crypto.randomUUID(),
      actor = crypto.randomUUID(),
      plan = crypto.randomUUID(),
      program = crypto.randomUUID(),
      enrol = crypto.randomUUID(),
      other = crypto.randomUUID();
    await db.query(
      "insert into organizations(id,name,email,cooperative_id,slug,status) values($1,'Test','test@example.invalid',$1::uuid::text,$1::uuid::text,'active')",
      [org],
    );
    await db.query(
      "insert into members(id,organization_id,member_id,full_name,email,status) values($1,$2,$1::uuid::text,'Member','member@example.invalid','approved')",
      [member, org],
    );
    await db.query(
      "insert into auth.users(id,email) values($1,'admin@example.invalid')",
      [actor],
    );
    await db.query(
      "insert into organization_admins(organization_id,user_id,full_name,email,status) values($1,$2,'Admin','admin@example.invalid','active')",
      [org, actor],
    );
    await db.query(
      "insert into member_wallets(member_id,organization_id,balance) values($1,$2,1000)",
      [member, org],
    );
    await db.query(
      "insert into savings_plans(id,member_id,organization_id,plan_name,target_amount,current_amount) values($1,$2,$3,'Goal',500,0)",
      [plan, member, org],
    );
    const move = (
      amount,
      action = "deposit",
      key = crypto.randomUUID(),
      tenant = org,
    ) =>
      db.query("select move_member_savings($1,$2,$3,$4,$5,$6) as result", [
        member,
        tenant,
        plan,
        amount,
        action,
        key,
      ]);
    const wallet = async () =>
      Number(
        (
          await db.query(
            "select balance from member_wallets where member_id=$1",
            [member],
          )
        ).rows[0].balance,
      );
    const saved = async () =>
      Number(
        (
          await db.query(
            "select current_amount from savings_plans where id=$1",
            [plan],
          )
        ).rows[0].current_amount,
      );
    const key = crypto.randomUUID();
    await move(200, "deposit", key);
    await move(200, "deposit", key);
    assert.equal(await wallet(), 800);
    assert.equal(await saved(), 200);
    await assert.rejects(move(201, "deposit", key), /different details/);
    await assert.rejects(move(900), /Insufficient/);
    await assert.rejects(move(-1), /valid amount/);
    await assert.rejects(move(1.111), /decimal/);
    await assert.rejects(
      move(1, "deposit", crypto.randomUUID(), other),
      /member not found/,
    );
    const request = async (amount) =>
      (
        await db.query(
          "select request_member_savings_release($1,$2,$3,$4,'An early release request') as result",
          [member, org, plan, amount],
        )
      ).rows[0].result;
    const r = await request(150);
    assert.equal(r.request.release_destination, "wallet");
    await assert.rejects(request(60), /unreserved/);
    await assert.rejects(move(60, "withdraw"), /unreserved/);
    await db.query(
      "update savings_plans set withdrawal_date=current_date+10 where id=$1",
      [plan],
    );
    await assert.rejects(move(10, "withdraw"), /withdrawal date/);
    const review = (action, id = r.request.id, user = actor, tenant = org) =>
      db.query(
        "select review_member_savings_release($1,$2,$3,$4,$5) as result",
        [tenant, id, user, action, "Reason for decision"],
      );
    await assert.rejects(review("disburse"), /Approve/);
    await assert.rejects(
      review("approve", r.request.id, other),
      /administrator/,
    );
    await review("approve");
    await review("approve");
    await review("disburse");
    await review("disburse");
    assert.equal(await wallet(), 950);
    assert.equal(await saved(), 50);
    await assert.rejects(review("reject"), /Only pending/);
    // Legacy manual-bank requests cannot accidentally generate a wallet credit.
    const legacy = crypto.randomUUID();
    await db.query(
      "insert into withdrawal_requests(id,member_id,organization_id,savings_plan_id,amount,status,bank_account_number,bank_account_name,bank_code) values($1,$2,$3,$4,10,'approved','0000000000','Test','000')",
      [legacy, member, org, plan],
    );
    await assert.rejects(review("disburse", legacy), /Legacy payout/);
    // An approved member can enrol and contribute, using the same programme as their cooperative.
    await db.query(
      "insert into savings_programs(id,organization_id,program_name,program_type,is_active,enrollment_open,minimum_contribution,maximum_contribution) values($1,$2,'Programme','flexible',true,true,10,100)",
      [program, org],
    );
    const join = (
      await db.query(
        "select enroll_cooperative_program($1,$2,$3,10,null) as result",
        [member, org, program],
      )
    ).rows[0].result;
    const enrollment = join.enrollment.id;
    const contribute = (
      amount,
      key = crypto.randomUUID(),
      enrollmentId = enrollment,
    ) =>
      db.query("select contribute_member_program($1,$2,$3,$4,$5,$6)", [
        member,
        org,
        enrollmentId,
        program,
        amount,
        key,
      ]);
    const ck = crypto.randomUUID();
    await contribute(20, ck);
    await contribute(20, ck);
    assert.equal(await wallet(), 920);
    await assert.rejects(
      contribute(20, crypto.randomUUID(), enrol),
      /enrolment/,
    );
    await assert.rejects(contribute(101), /limits/);
    const aggregate = (
      await db.query(
        "select enrolled_amount,total_contributed,contribution_count from member_program_enrollments where id=$1",
        [enrollment],
      )
    ).rows[0];
    assert.equal(Number(aggregate.enrolled_amount), 30);
    assert.equal(Number(aggregate.total_contributed), 30);
    assert.equal(aggregate.contribution_count, 2);
    // Failure at the last ledger write rolls every preceding update back.
    await db.exec(
      "create function fail_test_ledger() returns trigger language plpgsql as $$begin raise exception 'forced ledger failure';end$$;create trigger test_ledger before insert on transactions for each row execute function fail_test_ledger();",
    );
    await assert.rejects(contribute(10), /forced ledger/);
    assert.equal(await wallet(), 920);
    await db.query(
      "update savings_plans set withdrawal_date=null where id=$1",
      [plan],
    );
    await assert.rejects(move(10), /forced ledger/);
    assert.equal(await wallet(), 920);
    assert.equal(await saved(), 50);
    for (const role of ["anon", "authenticated"]) {
      await db.exec("set role " + role);
      await assert.rejects(move(1), /permission denied/);
      await assert.rejects(contribute(10), /permission denied/);
      await db.exec("reset role");
    }
  } finally {
    await db.close();
  }
});
test("canonical and legacy savings and application routes share signed member handling, and fake bank payouts never debit wallets", async () => {
  const calls = [];
  globalThis.__memberFlowCalls = calls;
  const mocks = {
    "next/server": `export const NextResponse={json:(b,o)=>Response.json(b,o)}`,
    "@/lib/member-auth": `export const getMemberSession=async()=>({memberId:'member',organizationId:'org'})`,
    "@/lib/supabase/server": `export function createAdminClient(){return {rpc:async(name,args)=>{globalThis.__memberFlowCalls.push({name,args});return {data:{success:true},error:null}}}}`,
  };
  const key = crypto.randomUUID();
  const req = () =>
    new Request("http://localhost/api", {
      method: "POST",
      headers: { "content-type": "application/json", "idempotency-key": key },
      body: JSON.stringify({ amount: 12 }),
    });
  for (const [path, params] of [
    ["savings/[id]/deposit", { id: "plan" }],
    ["savings-plans/[planId]/deposit", { planId: "plan" }],
    ["savings/[id]/withdraw", { id: "plan" }],
    ["savings-plans/[planId]/withdraw", { planId: "plan" }],
  ]) {
    const { POST } = await bundle(
      `export {POST} from './app/api/member/${path}/route'`,
      mocks,
    );
    assert.equal(
      (await POST(req(), { params: Promise.resolve(params) })).status,
      200,
    );
  }
  assert.equal(calls.length, 4);
  assert.ok(
    calls.every(
      (c) =>
        c.name === "move_member_savings" &&
        c.args.p_member === "member" &&
        c.args.p_org === "org" &&
        c.args.p_key === key,
    ),
  );
  const { POST } = await bundle(
    `export {POST} from './app/api/member/wallet/withdraw/route'`,
    mocks,
  );
  assert.equal((await POST(req())).status, 409);
  assert.equal(calls.length, 4);
  assert.match(
    readFileSync(root + "app/api/member/apply-service/route.ts", "utf8"),
    /services\/apply/,
  );
  assert.match(
    readFileSync(root + "app/api/member/loan/apply/route.ts", "utf8"),
    /loans\/apply/,
  );
  delete globalThis.__memberFlowCalls;
});
test("dashboard distinguishes unavailable balances, pending approvals and payable loans", async () => {
  const m = await bundle(`export * from './lib/member-dashboard'`);
  assert.equal(m.memberMoney(null), "Unavailable");
  assert.equal(m.memberMoney(NaN), "Unavailable");
  assert.match(m.memberMoney(0), /0\.00/);
  assert.equal(m.loanIsPayable("pending"), false);
  assert.equal(m.loanIsPayable("approved"), false);
  assert.equal(m.loanIsPayable("disbursed"), true);
  assert.equal(m.memberStatusLabel("approved"), "Approved membership");
});
test("the standalone repayment rollout debits member, credits cooperative and reduces a defaulted loan once with rollback on ledger failure", async () => {
  const db = new PGlite();
  try {
    await db.exec(readFileSync(root + "tests/fixtures/schema.sql", "utf8"));
    await db.exec(
      readFileSync(
        root +
          "supabase/migrations/20261018175729_cooperative_wallet_integrity.sql",
        "utf8",
      ),
    );
    await db.exec(
      readFileSync(
        root +
          "supabase/migrations/20261020082622_member_cooperative_flow_integrity.sql",
        "utf8",
      ),
    );
    const org = crypto.randomUUID(),
      member = crypto.randomUUID(),
      loan = crypto.randomUUID();
    await db.query(
      "insert into organizations(id,name,email,cooperative_id,slug) values($1::uuid,'Coop','test@example.invalid',$1::uuid::text,$1::uuid::text)",
      [org],
    );
    await db.query(
      "insert into members(id,organization_id,member_id,full_name,email,status) values($1::uuid,$2,$1::uuid::text,'Member','member@example.invalid','approved')",
      [member, org],
    );
    await db.query(
      "insert into member_wallets(member_id,organization_id,balance) values($1,$2,100)",
      [member, org],
    );
    await db.query(
      "insert into cooperative_wallets(organization_id,balance) values($1,0)",
      [org],
    );
    await db.query(
      "insert into loans(id,organization_id,member_id,loan_amount,interest_rate,duration_months,total_amount,monthly_payment,balance,status,application_date) values($1,$2,$3,100,0,1,100,100,100,'defaulted',now())",
      [loan, org, member],
    );
    const repay = (amount, key = crypto.randomUUID()) =>
      db.query("select repay_member_loan($1,$2,$3,$4,$5) as result", [
        member,
        org,
        loan,
        amount,
        key,
      ]);
    const key = crypto.randomUUID();
    await repay(30, key);
    await repay(30, key);
    await assert.rejects(repay(31, key), /Request ID already used/);
    await assert.rejects(repay(80), /remaining loan balance/);
    const balances = async () => {
      const rows = (
        await db.query(
          "select w.balance as member,c.balance as cooperative,l.balance as loan from member_wallets w,cooperative_wallets c,loans l where w.member_id=$1 and c.organization_id=$2 and l.id=$3",
          [member, org, loan],
        )
      ).rows[0];
      return Object.fromEntries(
        Object.entries(rows).map(([k, v]) => [k, Number(v)]),
      );
    };
    assert.deepEqual(await balances(), {
      member: 70,
      cooperative: 30,
      loan: 70,
    });
    assert.equal(
      Number(
        (await db.query("select count(*) as n from repayments")).rows[0].n,
      ),
      1,
    );
    assert.equal(
      Number(
        (await db.query("select count(*) as n from transactions")).rows[0].n,
      ),
      2,
    );
    await db.exec(
      "create function fail_repay_ledger() returns trigger language plpgsql as $$begin raise exception 'forced ledger failure';end$$;create trigger fail_repay before insert on transactions for each row execute function fail_repay_ledger();",
    );
    await assert.rejects(repay(10), /forced ledger/);
    assert.deepEqual(await balances(), {
      member: 70,
      cooperative: 30,
      loan: 70,
    });
    await db.exec("set role authenticated");
    await assert.rejects(repay(10), /permission denied/);
    await assert.rejects(
      db.query("select * from wallet_repayment_requests"),
      /permission denied/,
    );
    await db.exec("reset role");
  } finally {
    await db.close();
  }
});
test("member offer catalogue reads cooperative programmes and removes credentials; transient failures are visible", async () => {
  const s = { calls: [], error: null };
  globalThis.__catalogue = s;
  const mocks = {
    "next/server": `export const NextResponse={json:(b,o)=>Response.json(b,o)}`,
    "@/lib/member-auth": `export const getMemberSession=async()=>({memberId:'member',organizationId:'org'})`,
    "@/lib/supabase/server": `export function createAdminClient(){return {from(table){const s=globalThis.__catalogue;let data=table==='members'?{id:'member',full_name:'Member',password_hash:'never-expose',temporary_password:'never-expose'}:table==='organizations'?{id:'org',name:'Coop'}:table==='savings_programs'?[{id:'programme',minimum_contribution:10,maximum_contribution:100}]:[];const q={select:fields=>{s.calls.push([table,'select',fields]);return q},eq:(k,v)=>{s.calls.push([table,k,v]);return q},order:()=>q,single:async()=>({data,error:s.error}),then:resolve=>resolve({data,error:s.error})};return q}}}`,
  };
  const { GET } = await bundle(
    `export {GET} from './app/api/member/services/route'`,
    mocks,
  );
  let r = await GET();
  assert.equal(r.status, 200);
  const data = await r.json();
  assert.equal(data.member.password_hash, undefined);
  assert.equal(data.member.temporary_password, undefined);
  assert.equal(data.savingsPrograms[0].min_contribution, 10);
  assert.equal("loanTypes" in data, false);
  assert.ok(!s.calls.some(([table]) => table === "loan_types"));
  assert.ok(
    s.calls.some(
      ([table, k, v]) =>
        table === "savings_programs" && k === "organization_id" && v === "org",
    ),
  );
  assert.ok(
    s.calls.some(
      ([table, k, v]) =>
        table === "savings_programs" && k === "is_active" && v === true,
    ),
  );
  assert.ok(
    s.calls.some(
      ([table, k, v]) =>
        table === "organizations" &&
        k === "select" &&
        v === "id,name,cooperative_id",
    ),
  );
  assert.ok(
    !s.calls.some(([table]) => table === "cooperative_savings_programs"),
  );
  s.error = { code: "PGRST000" };
  assert.equal((await GET()).status, 503);
  delete globalThis.__catalogue;
});
test("loan submissions use the cooperative annual flat rate, require active tenant product, and reject unsupported quotes and invalid amounts", async () => {
  const s = {
    product: {
      id: "product",
      name: "Education",
      status: "active",
      min_amount: 100,
      max_amount: 5000,
      min_duration_months: 1,
      max_duration_months: 24,
      interest_rate: 12,
      interest_type: "flat",
      requires_guarantor: false,
      num_guarantors_required: 0,
    },
    insert: null,
    filters: [],
  };
  globalThis.__loanQuote = s;
  const { POST } = await bundle(
    `export {POST} from './app/api/member/loans/apply/route'`,
    {
      "next/server": `export const NextResponse={json:(b,o)=>Response.json(b,o)}`,
      "@/lib/member-auth": `export const getMemberSession=async()=>({memberId:'member',organizationId:'org'})`,
      "@/lib/supabase/server": `export function createAdminClient(){return {from(table){const s=globalThis.__loanQuote;let inserted=false;const q={select:()=>q,eq:(k,v)=>{s.filters.push([table,k,v]);return q},insert:data=>{s.insert=data;inserted=true;return q},single:async()=>({data:table==='members'?{id:'member',organization_id:'org',status:'approved'}:table==='loan_types'?s.product:{id:'loan',...s.insert},error:null}),then:resolve=>resolve({data:inserted?{id:'loan',...s.insert}:[],error:null})};return q}}}`,
    },
  );
  const submit = (patch = {}) =>
    POST(
      new Request("http://localhost/api/member/loans/apply", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          loanTypeId: "product",
          amount: "1200",
          duration: "12",
          purpose: "Purchase school equipment",
          applicantAddress: "Test street",
          employmentStatus: "self_employed",
          ...patch,
        }),
      }),
    );
  assert.equal((await submit()).status, 200);
  assert.equal(s.insert.status, "pending");
  assert.equal(s.insert.total_amount, 1344);
  assert.equal(s.insert.monthly_payment, 112);
  assert.equal(s.insert.interest_rate, 12);
  assert.ok(
    s.filters.some(
      ([table, k, v]) =>
        table === "loan_types" && k === "organization_id" && v === "org",
    ),
  );
  assert.ok(
    s.filters.some(
      ([table, k, v]) =>
        table === "loan_types" && k === "status" && v === "active",
    ),
  );
  assert.equal((await submit({ amount: "invalid" })).status, 400);
  assert.equal((await submit({ duration: "1.5" })).status, 400);
  s.product.interest_type = "fixed";
  s.product.interest_rate = 0;
  assert.equal((await submit()).status, 200);
  assert.equal(s.insert.total_amount, 1200);
  assert.equal(s.insert.monthly_payment, 100);
  s.product.interest_rate = 5.25;
  assert.equal(
    (
      await submit({
        amount: 1000,
        duration: 6,
        interest_rate: 99,
        total_amount: 1,
      })
    ).status,
    200,
  );
  assert.equal(s.insert.total_amount, 1026.25);
  assert.equal(s.insert.interest_rate, 5.25);
  s.product.processing_fee_percent = 1;
  assert.equal((await submit({ quoteReference: "stale" })).status, 409);
  assert.equal(
    (
      await submit({
        quoteReference: "1200/12/flat/5.25/1/1275",
        total_amount: 1,
      })
    ).status,
    200,
  );
  assert.equal(s.insert.total_amount, 1275);
  assert.equal(s.insert.pricing_snapshot.feeAmount, 12);
  assert.equal(s.insert.pricing_snapshot.totalInterest, 63);
  s.product.interest_type = "compound";
  assert.equal((await submit()).status, 409);
  delete globalThis.__loanQuote;
});
