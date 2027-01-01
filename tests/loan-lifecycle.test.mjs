import { test } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { build } from "esbuild";
const bundle = await build({
  entryPoints: ["lib/loan-quote.ts"],
  bundle: true,
  write: false,
  format: "esm",
});
const { productQuote } = await import(
  "data:text/javascript;base64," +
    Buffer.from(bundle.outputFiles[0].contents).toString("base64")
);

test("loan life cycle, agreement, collection safety, recovery and clearance", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  const read = (path) => readFileSync(path, "utf8");
  await db.exec(read("tests/fixtures/schema.sql"));
  await db.exec(read("tests/fixtures/triggers.sql"));
  const files = readdirSync("supabase/migrations")
    .sort()
    .map((name) => "supabase/migrations/" + name);
  if (!files.some((name) => name.endsWith("_loan_lifecycle.sql")))
    files.push("scripts/loan_lifecycle.sql");
  // Freeze only the isolated test database clock, never expose a date parameter to the daily job.
  await db.exec(`create function public.fixture_clock() returns timestamptz language sql stable as $$select current_setting('test.clock')::timestamptz$$;
 set test.clock='2030-01-31 10:00:00+00';`);
  for (const f of files) {
    const source = read(f);
    await db.exec(
      f.endsWith("loan_lifecycle.sql")
        ? source.replaceAll("now()", "public.fixture_clock()")
        : source,
    );
  }
  await db.exec(read("scripts/member_lending_identity.sql"));
  await db.exec(read("scripts/ninja_member_identity.sql"));
  await db.exec(read("scripts/remote_identity_and_member_accounts.sql"));
  await db.exec(read("scripts/member_removal.sql"));
  await db.exec(read("scripts/member_followup.sql"));
  const ids = Array.from({ length: 12 }, () => crypto.randomUUID());
  const [
    org,
    owner,
    member,
    g1,
    g2,
    product,
    other,
    loan,
    second,
    third,
    otherOwner,
  ] = ids;
  const query = async (sql, ...params) => (await db.query(sql, params)).rows;
  const one = async (sql, ...params) => (await query(sql, ...params))[0];
  const rpc = async (name, ...params) =>
    (
      await one(
        "select public." +
          name +
          "(" +
          params.map((_, i) => "$" + (i + 1)).join(",") +
          ") as result",
        ...params,
      )
    ).result;
  await db.exec(`insert into auth.users(id,email) values('${owner}','owner@example.invalid'),('${otherOwner}','two@example.invalid');
 insert into organizations(id,name,email,slug,cooperative_id,status,subscription_plan,subscription_status,subscription_end_date)
 values('${org}','Example','coop@example.invalid','example','EX','active','standard_monthly','active','2099-01-01'),
 ('${other}','Other','other@example.invalid','other','OT','active','standard_monthly','active','2099-01-01');
 insert into organization_admins(organization_id,user_id,email,full_name,status) values('${org}','${owner}','owner@example.invalid','Owner','active'),('${org}','${otherOwner}','two@example.invalid','Second','active');
 insert into members(id,organization_id,member_id,full_name,email,status,phone,created_at) values
 ('${member}','${org}','MEM01','Borrower','borrower@example.invalid','active','08000000000','2026-01-01'),
 ('${g1}','${org}','MEM02','First','first@example.invalid','active','08000000001','2026-01-01'),
 ('${g2}','${org}','MEM03','Second','second@example.invalid','active','08000000002','2026-01-01');
 insert into member_wallets(member_id,organization_id,balance) values('${member}','${org}',500);
 insert into cooperative_wallets(organization_id,balance) values('${org}',10000);
 insert into loan_types(id,organization_id,name,interest_rate,min_amount,max_amount,min_duration_months,max_duration_months,requires_guarantor,num_guarantors_required,independent_review)
 values('${product}','${org}','Education',12,100,5000,1,12,true,2,true);`);
  await db.exec("set role service_role");
  {
    const unused=crypto.randomUUID(), linked=crypto.randomUUID();
    const remove=(id,archive=false,admin=owner)=>rpc("remove_unused_member",org,id,admin,archive);
    await db.exec("reset role");
    await db.exec(`insert into members(id,organization_id,member_id,full_name,email,status)
      values('${unused}','${org}','MEM04','Unused','unused@example.invalid','active'),
      ('${linked}','${org}','MEM05','Linked','linked@example.invalid','active');
      insert into member_wallets(member_id,organization_id,balance) values('${unused}','${org}',0);
      insert into member_payment_intents(id,organization_id,member_id,amount,reference)
      values(gen_random_uuid(),'${org}','${linked}',100,'retained');
      set role service_role;`);
    assert.equal(await remove(unused,false,member),"denied");
    assert.equal(await remove(member),"open");
    await db.exec("reset role");
    await query("insert into member_identity_reviews(member_id,organization_id,method) values($1,$2,'in_person')",unused,org);
    await db.exec("set role service_role");
    assert.equal(await remove(unused),"history");
    assert.equal((await one("select count(*)::int n from member_identity_reviews where member_id=$1",unused)).n,1);
    await db.exec("reset role");
    await query("delete from member_identity_reviews where member_id=$1",unused);
    await db.exec("set role service_role");
    assert.equal(await remove(unused),"deleted");
    assert.equal(await remove(unused),"missing");
    assert.equal(await remove(linked),"checkout");
    assert.equal((await one("select status from members where id=$1",linked)).status,"active");
    assert.equal(await remove(linked,true),"archived");
    assert.equal((await one("select status from members where id=$1",linked)).status,"inactive");
    assert.equal((await one("select reference from member_payment_intents where member_id=$1",linked)).reference,"retained");
  }
  const quote = productQuote(1200, { interest_rate: 12 }, 3);
  const submit = async (id, numbers = ["MEM02", "MEM03"]) =>
    query(
      `insert into loans(id,organization_id,member_id,loan_type_id,loan_amount,interest_rate,duration_months,total_amount,monthly_payment,balance,status,application_date,pricing_snapshot,guarantor_phone,guarantor2_phone)
 select $1,organization_id,$2,id,1200,interest_rate,3,1236,412,1236,'pending',now(),$3::jsonb||jsonb_build_object('productUpdated',updated_at),'08000000001','+2348000000002' from loan_types where id=$4`,
      id,
      member,
      JSON.stringify({
        ...quote.snapshot,
        instalments: quote.schedule,
        guarantorNumbers: numbers,
      }),
      product,
    );
  const act = async (id, action, actor = member, params = {}) => {
    const { revision } = await one(
      "select revision from loan_cases where loan_id=$1",
      id,
    );
    return rpc(
      "loan_case_action",
      org,
      id,
      actor,
      [owner, otherOwner].includes(actor) ? "owner" : "member",
      action,
      JSON.stringify({
        revision,
        note: "Reviewed affordability and repayment capacity",
        ...params,
      }),
    );
  };
  const approve = (id, actor = otherOwner) =>
    rpc(
      "decide_cooperative_loan",
      org,
      id,
      actor,
      "approve",
      "Committee decision",
    );
  const available = () =>
    one(
      "select w.balance::int as member,c.balance::int as coop from member_wallets w,cooperative_wallets c where w.member_id=$1 and c.organization_id=$2",
      member,
      org,
    );
  const statement = (id) => rpc("loan_statement", org, member, id);
  const collect = async (id, num = 1) =>
    rpc(
      "collect_loan_instalment",
      (
        await one(
          "select id from loan_repayment_schedules where loan_id=$1 and installment_number=$2",
          id,
          num,
        )
      ).id,
    );
  const repay = (id, amount, key = crypto.randomUUID()) =>
    rpc("repay_member_loan", member, org, id, amount, key);
  const clock = (date) => db.exec("set test.clock='" + date + " 10:00:00+00'");
  assert.equal(
    (await rpc("loan_qualification", org, member, product, 9000, 3)).isEligible,
    false,
  );
  const identity = (actor, role, action, review = null, tenant = org) =>
    rpc("member_identity_action", tenant, actor, role, action, review, null);
  await assert.rejects(submit(loan), /identity verification/);
  // No identity information or provider references are accepted from the browser.
  const start = (who) => rpc("ninja_member_start", org, who, "vf_test");
  await assert.rejects(start(member), /first name/);
  await query(
    "update members set first_name='James',last_name='Bond',date_of_birth='1975-01-01' where organization_id=$1",
    org,
  );
  const bind = async (who, sid) => {
    const a = await start(who);
    assert.deepEqual(a.values, {
      first_name: "James",
      last_name: "Bond",
      date_of_birth: "1975-01-01",
    });
    await query(
      "update ninja_member_attempts set state='pending',session_id=$1 where id=$2",
      sid,
      a.id,
    );
    return a.id;
  };
  await db.exec("set role authenticated");
  await assert.rejects(start(member), /permission denied/);
  await assert.rejects(
    query("select * from public.ninja_member_attempts"),
    /permission denied/,
  );
  await db.exec("set role service_role");
  const aid = await bind(member, "vs_test");
  const finish = (who, id, sid, outcome, tenant = org) =>
    rpc("ninja_member_finish", tenant, who, id, sid, outcome);
  await assert.rejects(start(member), /24 hours/);
  await assert.rejects(finish(g1, aid, "vs_test", "verified"), /not found/);
  await assert.rejects(
    finish(member, aid, "vs_other", "verified"),
    /not found/,
  );
  await assert.rejects(
    finish(member, aid, "vs_test", "verified", other),
    /Active member/,
  );
  for (let i = 0; i < 2; i++)
    assert.equal(await finish(member, aid, "vs_test", "verified"), "verified");
  assert.equal(await rpc("member_identity_current", org, member), false);
  const row = await one(
    "select id,method,state from member_identity_reviews where provider_session='vs_test'",
  );
  assert.equal(row.state, "pending");
  assert.equal(row.method, "ninja");
  await assert.rejects(submit(loan), /identity verification/);
  await identity(owner, "owner", "retry", row.id);
  const secondCheck = await bind(g1, "vs_second");
  await query("update members set last_name='Changed' where id=$1", g1);
  await assert.rejects(
    finish(g1, secondCheck, "vs_second", "verified"),
    /no longer/,
  );
  const reviewCheck = await bind(g2, "vs_third");
  await finish(g2, reviewCheck, "vs_third", "review");
  const manual = await one(
    "select id,method from member_identity_reviews where provider_session='vs_third'",
  );
  assert.equal(manual.method, "ninja_review");
  await identity(owner, "owner", "retry", manual.id);
  await query(
    "update ninja_member_attempts set started_at=now()-interval '2 days'",
  );
  await query("update members set last_name='Bond' where id=$1",g1);
  const failed = await bind(g1, "vs_fourth");
  await finish(g1, failed, "vs_fourth", "failed");
  assert.equal(
    (
      await query(
        "select id from member_identity_reviews where provider_session='vs_fourth'",
      )
    ).length,
    0,
  );
  await query(
    "insert into ninja_member_attempts(organization_id,member_id,flow_id,state) select $1,$2,'vf_test','failed' from generate_series(1,9)",
    org,
    g1,
  );
  await assert.rejects(start(member), /daily limit/);
  const request = await identity(member, "member", "request");
  assert.equal(await identity(member, "member", "request"), request);
  await assert.rejects(
    identity(member, "member", "verify", request),
    /Invalid identity/,
  );
  await assert.rejects(
    identity(owner, "owner", "verify", request, other),
    /administrator/,
  );
  await assert.rejects(
    identity(g1, "owner", "verify", request),
    /administrator/,
  );
  await identity(owner, "owner", "retry", request);
  await assert.rejects(
    identity(owner, "owner", "verify", request),
    /Request changed/,
  );
  const photos = (who,birth="1975-01-01",tenant=org) =>
    rpc("submit_remote_identity",tenant,who,birth,"a".repeat(150),"b".repeat(150));
  await assert.rejects(photos(member,"1970-01-01"),/date of birth/);
  await assert.rejects(photos(member,"1975-01-01",other),/Active membership|active membership/);
  const verify = async who=>{
    const rid=await photos(who);
    await assert.rejects(photos(who),/already with/);
    await assert.rejects(identity(owner,"owner","verify",rid),/Open the current/);
    await query("update identity_evidence set viewed_by=$1 where review_id=$2",owner,rid);
    await identity(owner,"owner","verify",rid);
    assert.equal((await query("select 1 from identity_evidence where review_id=$1",rid)).length,0);
  };
  await verify(member);
  await db.exec("reset role");
  await query("insert into paystack_settings(organization_id,public_key,secret_key,is_enabled) values($1,'pk_live_fixture','sk_live_fixture',true)",org);
  const hash=(await one("select encode(sha256(convert_to('sk_live_fixture','UTF8')),'hex') as k")).k;
  const reserve=(who)=>rpc("reserve_member_deposit",org,who,hash,crypto.randomUUID());
  await assert.rejects(reserve(member),/unavailable/);
  await query("update paystack_settings set member_accounts_enabled=true where organization_id=$1",org);
  await db.exec("set role service_role");
  await assert.rejects(reserve(g1),/identity/);
  const issued=await reserve(member);
  await assert.rejects(reserve(member),/Already requested/);
  await query("update member_deposit_accounts set customer_code='CUS_person',lease_until=null where id=$1",issued.id);
  await assert.rejects(query("update paystack_settings set secret_key='sk_test_other' where organization_id=$1",org),/Reconcile/);
  await db.exec("reset role;set role authenticated");
  await assert.rejects(query("select * from identity_evidence"),/permission denied/);
  await assert.rejects(query("select * from member_deposit_accounts"),/permission denied/);
  await db.exec("reset role;set role service_role");
  assert.equal(await rpc("member_identity_current", other, member), false);
  await db.exec("reset role");
  await query("update members set phone='08010001212' where id=$1", member);
  await db.exec("set role service_role");
  assert.equal(await rpc("member_identity_current", org, member), false);
  await verify(member);
  await db.exec(
    "reset role;update organizations set subscription_plan='basic_monthly';set role service_role",
  );
  await assert.rejects(submit(loan), /Standard/);
  await db.exec(
    "reset role;update organizations set subscription_plan='standard_monthly';set role service_role",
  );
  await assert.rejects(submit(loan, ["MEM01", "MEM02"]), /guarantor/);
  await submit(loan);
  assert.deepEqual(await rpc("loan_portfolio", other, null, null), []);
  assert.equal(await rpc("loan_statement", org, g1, loan), null);
  assert.equal(
    (await rpc("loan_guarantee_inbox", org, g1))[0].borrower,
    "Borrower",
  );
  assert.equal(
    (await rpc("loan_portfolio", org, member, null))[0].eligibility,
    null,
  );
  assert.equal(
    (await rpc("loan_portfolio", org, null, null))[0].guarantees.length,
    2,
  );
  await assert.rejects(approve(loan), /guarantor/);
  await assert.rejects(act(loan, "guarantee"), /closed/);
  await assert.rejects(act(loan, "fund"), /Invalid member/);
  await assert.rejects(act(loan, "assess", owner), /guarantors/);
  await assert.rejects(act(loan, "guarantee", g1), /identity verification/);
  await verify(g1);
  await verify(g2);
  await query(
    "update loan_cases set guarantee_limit=1000 where loan_id=$1",
    loan,
  );
  await assert.rejects(act(loan, "guarantee", g1), /guarantee limit/);
  await query(
    "update loan_cases set guarantee_limit=1236 where loan_id=$1",
    loan,
  );
  await act(loan, "guarantee", g1);
  await assert.rejects(act(loan, "guarantee", g1), /already answered/);
  await act(loan, "guarantee", g2);
  await assert.rejects(approve(loan), /assessment/);
  await act(loan, "assess", owner);
  await assert.rejects(approve(loan, owner), /different officer/);
  await approve(loan);
  await assert.rejects(act(loan, "authorise", owner), /acceptance/);
  await assert.rejects(act(loan, "accept", g1), /unavailable/);
  await act(loan, "accept");
  await assert.rejects(act(loan, "fund", owner, { amount: 1200 }), /principal/);
  await act(loan, "authorise", owner);
  await assert.rejects(act(loan, "fund", owner, { amount: 1201 }), /principal/);
  assert.deepEqual(await available(), { member: 500, coop: 10000 });
  await query(
    "update member_identity_reviews set expires_at=now()-interval '1 day', reviewed_at=now()-interval '1 year' where member_id=$1 and state='verified'",
    member,
  );
  await assert.rejects(
    act(loan, "fund", owner, { amount: 1200 }),
    /identity verification/,
  );
  assert.deepEqual(await available(), { member: 500, coop: 10000 });
  await verify(member);
  await act(loan, "fund", owner, { amount: 1200 });
  await assert.rejects(act(loan, "fund", owner, { amount: 1200 }), /unfunded/);
  assert.deepEqual(await available(), { member: 1700, coop: 8800 });
  assert.equal((await statement(loan)).schedule[0].date, "2030-02-28");
  assert.equal((await statement(loan)).schedule[1].date, "2030-03-31");
  await assert.rejects(submit(second), /open loan/);
  await act(loan, "enable");
  await act(loan, "revoke");
  assert.equal((await collect(loan)).status, "skipped");
  const key = crypto.randomUUID();
  await repay(loan, 100, key);
  assert.equal((await repay(loan, 100, key)).replayed, true);
  await assert.rejects(repay(loan, 1, key), /already used/);
  await clock("2030-02-28");
  assert.equal((await collect(loan)).status, "manual");
  assert.deepEqual(await available(), { member: 1600, coop: 8900 });
  await repay(loan, 312);
  await act(loan, "enable");
  await clock("2030-03-31");
  assert.equal(
    (await query("select * from public.loan_due_today(null)")).length,
    1,
  );
  await repay(loan, 12);
  assert.equal((await collect(loan, 2)).amount, 400);
  assert.equal((await collect(loan, 2)).status, "skipped");
  assert.deepEqual(await available(), { member: 876, coop: 9624 });
  const before = await statement(loan);
  await act(loan, "request_help");
  await act(loan, "recovery", owner);
  await act(loan, "propose", owner, { months: 1 });
  await assert.rejects(
    act(loan, "accept_plan", member, { revision: before.revision }),
    /changed/,
  );
  await act(loan, "accept_plan");
  assert.equal((await statement(loan)).schedule[2].date, "2030-05-30");
  assert.equal(
    (await rpc("loan_portfolio", org, null, null))[0].automatic,
    false,
  );
  await act(loan, "enable");
  await clock("2030-05-30");
  await db.exec(
    "reset role; alter table transactions add constraint simulate_failure check (description<>'Loan repayment received') not valid;set role service_role",
  );
  assert.equal((await collect(loan, 3)).status, "review");
  assert.deepEqual(await available(), { member: 876, coop: 9624 });
  await db.exec(
    "reset role; alter table transactions drop constraint simulate_failure;set role service_role",
  );
  assert.equal((await collect(loan, 3)).status, "manual");
  assert.equal((await repay(loan, 412)).isFullyPaid, true);
  assert.deepEqual(await available(), { member: 464, coop: 10036 });
  assert.equal((await statement(loan)).payments.length, 5);
  assert.equal((await statement(loan)).verified, true);
  assert.equal(
    (await one("select status from loans where id=$1", loan)).status,
    "completed",
  );
  assert.equal((await one("select count(*)::int n from transactions")).n, 12);
  for (const id of [second, third]) {
    await submit(id);
    await act(id, "guarantee", g1);
    await act(id, "guarantee", g2);
    await act(id, "assess", owner);
    await approve(id);
    await act(id, "accept");
    await act(id, "authorise", owner);
    await act(id, "fund", owner, { amount: 1200 });
    await act(id, "enable");
    if (id === second) {
      await clock("2030-06-30");
      await query(
        "update loan_repayment_schedules set interest_amount=99 where loan_id=$1 and installment_number=1",
        id,
      );
      const balances = await available();
      assert.equal((await collect(id)).status, "review");
      assert.deepEqual(await available(), balances);
      await query(
        "update loan_repayment_schedules set interest_amount=12 where loan_id=$1 and installment_number=1",
        id,
      );
      await repay(id, 1236);
    } else {
      await clock("2030-07-30");
      await query(
        "update member_wallets set balance=0 where member_id=$1",
        member,
      );
      assert.equal((await collect(id)).status, "insufficient");
      assert.equal((await collect(id)).status, "manual");
    }
  }
  assert.equal(
    (
      await one(
        "select has_function_privilege('authenticated','public.loan_case_action(uuid,uuid,uuid,text,text,jsonb)','execute') ok",
      )
    ).ok,
    false,
  );
});

async function routes() {
  const mocks = {
    "next/server": "export const NextResponse={json:(x,o)=>Response.json(x,o)}",
    "@/lib/activity-sms":
      "export async function sendActivitySMS(o){globalThis.loanMock.sent.push(o)}",
    "@/lib/member-auth":
      "export async function getMemberSession(){return globalThis.loanMock.member}",
    "@/lib/staff-owner":
      "export async function staffOwner(){return globalThis.loanMock.owner}",
    "@/lib/member-action-password":
      "export async function confirmMemberActionPassword(s,p){return p==='confirmed'?null:Response.json({error:'Denied'},{status:403})}",
    "@/lib/supabase/server":
      "export function createAdminClient(){return globalThis.loanMock.db}",
  };
  const output = await build({
    stdin: {
      contents: `export {GET as cron} from './app/api/cron/process-loan-repayments/route'
 export {POST as member,GET as read} from './app/api/member/loan-management/route'
 export {POST as owner} from './app/api/cooperative/loan-management/route'`,
      resolveDir: process.cwd(),
      loader: "ts",
    },
    write: false,
    bundle: true,
    platform: "node",
    format: "esm",
    plugins: [
      {
        name: "loan-api",
        setup(b) {
          b.onResolve({ filter: /.*/ }, (x) =>
            x.path in mocks ? { path: x.path, namespace: "mock" } : null,
          );
          b.onLoad({ filter: /.*/, namespace: "mock" }, (x) => ({
            contents: mocks[x.path],
          }));
        },
      },
    ],
  });
  return import(
    "data:text/javascript;base64," +
      Buffer.from(output.outputFiles[0].contents).toString("base64")
  );
}
test("loan API binds identity to session, requires fresh member confirmation and hides password from RPC", async (t) => {
  const calls = [];
  const state = (globalThis.loanMock = {
    db: {
      async rpc(name, args) {
        calls.push({ name, args });
        return { data: name === "loan_case_action" ? { success: true } : [] };
      },
    },
    sent: [],
  });
  t.after(() => delete globalThis.loanMock);
  const { member, owner, read } = await routes();
  const request = (password) =>
    new Request("https://example.invalid/api/member/loan-management", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "enable",
        loanId: crypto.randomUUID(),
        p_org: "foreign",
        p_actor: "attacker",
        p_kind: "owner",
        password,
      }),
    });
  assert.equal((await member(request())).status, 403);
  assert.equal((await owner(request())).status, 403);
  state.member = {
    memberId: "signed-in",
    organizationId: "ours",
    status: "active",
  };
  assert.equal((await member(request("wrong"))).status, 403);
  assert.equal(calls.length, 0);
  assert.equal((await member(request("confirmed"))).status, 200);
  assert.deepEqual(
    [calls[0].args.p_actor, calls[0].args.p_org, calls[0].args.p_kind],
    ["signed-in", "ours", "member"],
  );
  assert.ok(!JSON.stringify(calls).includes("confirmed"));
  await read(
    new Request(
      "https://example.invalid/api/member/loan-management?p_member=other",
    ),
  );
  assert.equal(calls[1].args.p_member, "signed-in");
  assert.equal(calls[2].args.p_member, "signed-in");
});
test("daily loan job is authenticated, never accepts an amount or date, and only notifies committed attempts", async (t) => {
  const prior = process.env.CRON_SECRET;
  process.env.CRON_SECRET = "test-only";
  t.after(() => {
    delete globalThis.loanMock;
    if (prior === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = prior;
  });
  const calls = [];
  const state = (globalThis.loanMock = {
    sent: [],
    db: {
      async rpc(name, args) {
        calls.push({ name, args });
        if (name === "loan_due_today")
          return { data: [{ instalment: "one" }, { instalment: "two" }] };
        return {
          data:
            args.p_instalment === "one"
              ? {
                  status: "paid",
                  amount: 17,
                  reference: "req",
                  org: "ours",
                  member: "a",
                }
              : { status: "skipped" },
        };
      },
    },
  });
  const { cron } = await routes();
  assert.equal(
    (await cron(new Request("https://example.invalid"))).status,
    401,
  );
  assert.equal(calls.length, 0);
  const result = await cron(
    new Request("https://example.invalid?date=2040-03-01&amount=999", {
      headers: { authorization: "Bearer test-only" },
    }),
  );
  assert.equal((await result.json()).totals.paid, 1);
  assert.deepEqual(calls[1], {
    name: "collect_loan_instalment",
    args: { p_instalment: "one" },
  });
  assert.equal(state.sent.length, 1);
  assert.equal(state.sent[0].amount, 17);
});
