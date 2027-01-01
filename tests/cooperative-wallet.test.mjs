import { test } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { build } from "esbuild";
const root = new URL("../", import.meta.url).pathname;
async function source(entry, mocks = {}) {
  const b = await build({
    stdin: { contents: entry, loader: "ts", resolveDir: root },
    bundle: true,
    write: false,
    platform: "node",
    format: "esm",
    tsconfig: root + "tsconfig.json",
    plugins: [
      {
        name: "boundaries",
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
      Buffer.from(b.outputFiles[0].text).toString("base64")
  );
}
test("cooperative wallet operations conserve balances, reject cross-tenant transfers, deduplicate deposits, reserve payouts, and refund exactly once", async () => {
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
          "supabase/migrations/20261018182132_protect_payment_credentials.sql",
        "utf8",
      ),
    );
    const org = crypto.randomUUID(),
      other = crypto.randomUUID(),
      member = crypto.randomUUID(),
      outsider = crypto.randomUUID(),
      actor = crypto.randomUUID();
    for (const id of [org, other])
      await db.query(
        "insert into organizations(id,name,email,cooperative_id,slug,status,subscription_plan,subscription_status) values($1::uuid,'Wallet test','wallet@example.invalid',$1::uuid::text,$1::uuid::text,'active','standard_monthly','active')",
        [id],
      );
    for (const [id, tenant] of [
      [member, org],
      [outsider, other],
    ])
      await db.query(
        "insert into members(id,organization_id,member_id,full_name,email,status) values($1::uuid,$2,$1::uuid::text,'Member','member@example.invalid','active')",
        [id, tenant],
      );
    await db.query("insert into auth.users(id,email) values($1,$2)", [
      actor,
      "actor@example.invalid",
    ]);
    const op = async (kind, amount, target = null, id = crypto.randomUUID()) =>
      (
        await db.query(
          "select cooperative_wallet_operation($1,$2,$3,$4,$5,$6,$7,$8) as result",
          [id, org, actor, kind, amount, target, "TEST-" + id, "Unit test"],
        )
      ).rows[0].result;
    const depositId = crypto.randomUUID();
    await op("deposit", 1000, null, depositId);
    const replay = await op("deposit", 1000, null, depositId);
    assert.equal(replay.replayed, true);
    await assert.rejects(
      op("deposit", 2000, null, depositId),
      /Request already used/,
    );
    await assert.rejects(
      op("transfer", 100, outsider),
      /Active member not found/,
    );
    await op("transfer", 250, member);
    let c = (
      await db.query(
        "select balance,total_loans_disbursed from cooperative_wallets where organization_id=$1",
        [org],
      )
    ).rows[0];
    assert.equal(Number(c.balance), 750);
    assert.equal(Number(c.total_loans_disbursed), 0);
    assert.equal(
      Number(
        (
          await db.query(
            "select balance from member_wallets where member_id=$1",
            [member],
          )
        ).rows[0].balance,
      ),
      250,
    );
    await assert.rejects(
      op("transfer", 1000, member),
      /Insufficient cooperative funds/,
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
      250,
    );
    const payout = await op("payout", 100);
    assert.equal(payout.status, "pending");
    await db.query("select settle_cooperative_payout($1,$2,'failed')", [
      payout.id,
      org,
    ]);
    await db.query("select settle_cooperative_payout($1,$2,'failed')", [
      payout.id,
      org,
    ]);
    assert.equal(
      Number(
        (
          await db.query(
            "select balance from cooperative_wallets where organization_id=$1",
            [org],
          )
        ).rows[0].balance,
      ),
      750,
    );
    const paid = await op("payout", 50);
    await db.query("select settle_cooperative_payout($1,$2,'completed')", [
      paid.id,
      org,
    ]);
    await db.query("select settle_cooperative_payout($1,$2,'completed')", [
      paid.id,
      org,
    ]);
    c = (
      await db.query(
        "select balance,total_withdrawals from cooperative_wallets where organization_id=$1",
        [org],
      )
    ).rows[0];
    assert.equal(Number(c.balance), 700);
    assert.equal(Number(c.total_withdrawals), 50);
    const summary = (
      await db.query("select cooperative_funds_summary($1) as funds", [org])
    ).rows[0].funds;
    assert.equal(Number(summary.member_wallet_funds), 250);
    assert.equal(Number(summary.pending_payouts), 0);
    // Every completed transfer has a balanced debit and credit ledger pair.
    const ledger = (
      await db.query(
        "select metadata->>'direction' as direction,amount from transactions where transaction_type='transfer' order by metadata->>'direction'",
      )
    ).rows;
    assert.equal(ledger.length, 2);
    assert.equal(Number(ledger[0].amount), Number(ledger[1].amount));
    for (const role of ["anon", "authenticated"]) {
      await db.exec("set role " + role);
      await assert.rejects(
        db.query("select secret_key from public.paystack_settings"),
        /permission denied/,
      );
      await assert.rejects(
        db.query("select * from cooperative_wallet_operations"),
        /permission denied/,
      );
      await assert.rejects(
        db.query("select cooperative_funds_summary($1)", [org]),
        /permission denied/,
      );
      await db.exec("reset role");
    }
    // Programme contribution review updates wallet, held savings, gross contributions and ledger together.
    const program = crypto.randomUUID(),
      enrol = crypto.randomUUID(),
      req = crypto.randomUUID();
    await db.query(
      "insert into savings_programs(id,organization_id,program_name,program_type) values($1,$2,'Test','flexible')",
      [program, org],
    );
    await db.query(
      "insert into member_program_enrollments(id,program_id,member_id,organization_id) values($1,$2,$3,$4)",
      [enrol, program, member, org],
    );
    await db.query(
      "insert into savings_contribution_requests(id,enrollment_id,member_id,organization_id,request_type,amount) values($1,$2,$3,$4,'contribution',100)",
      [req, enrol, member, org],
    );
    await db.query(
      "select review_cooperative_savings_request($1,$2,$3,'approve','')",
      [req, org, actor],
    );
    await db.query(
      "select review_cooperative_savings_request($1,$2,$3,'approve','')",
      [req, org, actor],
    );
    let e = (
      await db.query(
        "select enrolled_amount,total_contributed from member_program_enrollments where id=$1",
        [enrol],
      )
    ).rows[0];
    assert.equal(Number(e.enrolled_amount), 100);
    assert.equal(Number(e.total_contributed), 100);
    assert.equal(
      Number(
        (
          await db.query(
            "select balance from member_wallets where member_id=$1",
            [member],
          )
        ).rows[0].balance,
      ),
      150,
    );
    const withdrawal = crypto.randomUUID();
    await db.query(
      "insert into savings_contribution_requests(id,enrollment_id,member_id,organization_id,request_type,amount) values($1,$2,$3,$4,'withdrawal',40)",
      [withdrawal, enrol, member, org],
    );
    await db.query(
      "select review_cooperative_savings_request($1,$2,$3,'approve','')",
      [withdrawal, org, actor],
    );
    e = (
      await db.query(
        "select enrolled_amount,total_contributed from member_program_enrollments where id=$1",
        [enrol],
      )
    ).rows[0];
    assert.equal(Number(e.enrolled_amount), 60);
    assert.equal(Number(e.total_contributed), 100);
    const bad = crypto.randomUUID();
    await db.query(
      "insert into savings_contribution_requests(id,enrollment_id,member_id,organization_id,request_type,amount) values($1,$2,$3,$4,'contribution',9999)",
      [bad, enrol, member, org],
    );
    await assert.rejects(
      db.query(
        "select review_cooperative_savings_request($1,$2,$3,'approve','')",
        [bad, org, actor],
      ),
      /Insufficient member wallet balance/,
    );
    assert.equal(
      (
        await db.query(
          "select status from savings_contribution_requests where id=$1",
          [bad],
        )
      ).rows[0].status,
      "pending",
    );
    const signup = crypto.randomUUID();
    await db.query(
      "insert into savings_programs(id,organization_id,program_name,program_type,minimum_contribution,maximum_contribution,max_participants) values($1,$2,'Signup','flexible',10,50,1)",
      [signup, org],
    );
    const join = () =>
      db.query(
        "select enroll_cooperative_program($1,$2,$3,40,null) as result",
        [member, org, signup],
      );
    await join();
    const beforeReplay = Number(
      (
        await db.query(
          "select balance from member_wallets where member_id=$1",
          [member],
        )
      ).rows[0].balance,
    );
    await join();
    assert.equal(
      Number(
        (
          await db.query(
            "select balance from member_wallets where member_id=$1",
            [member],
          )
        ).rows[0].balance,
      ),
      beforeReplay,
    );
    const nextReq = crypto.randomUUID();
    await db.query(
      "insert into savings_contribution_requests(id,enrollment_id,member_id,organization_id,request_type,amount) values($1,$2,$3,$4,'contribution',10)",
      [nextReq, enrol, member, org],
    );
    await db.exec(
      "create function public.fail_contribution_for_test() returns trigger language plpgsql as $$ begin raise exception 'forced ledger failure'; end $$;create trigger test_failure before insert on public.savings_contributions for each row execute function public.fail_contribution_for_test();",
    );
    await assert.rejects(
      db.query(
        "select review_cooperative_savings_request($1,$2,$3,'approve','')",
        [nextReq, org, actor],
      ),
      /forced ledger failure/,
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
      beforeReplay,
    );
    assert.equal(
      (
        await db.query(
          "select status from savings_contribution_requests where id=$1",
          [nextReq],
        )
      ).rows[0].status,
      "pending",
    );
    const totals = (
      await db.query("select member_dashboard_totals($1,$2) as totals", [
        member,
        org,
      ])
    ).rows[0].totals;
    assert.equal(Number(totals.programme_savings), 100);
  } finally {
    await db.close();
  }
});
test("all plans receive basic activity; extended metadata/filtering and safe CSV are tier-specific", async () => {
  const { cooperativeLogPolicy: policy, csvCell } = await source(
    `export * from './lib/cooperative-plans'`,
  );
  assert.equal(policy("basic_monthly").days, 7);
  assert.equal(policy("trial").limit, 50);
  assert.equal(policy("standard_annual").days, 90);
  assert.equal(policy("standard_monthly").filters, true);
  assert.equal(policy("basic_annual").export, false);
  assert.equal(policy("premium_annual").export, true);
  assert.equal(policy("premium_monthly").days, 365);
  assert.equal(csvCell('=HYPERLINK("bad")'), '"\'=HYPERLINK(""bad"")"');
});
test("payment settings GET omits secrets and blank saves retain stored keys while rejecting mode mismatches", async () => {
  const state = { writes: [] };
  globalThis.__gatewayTest = state;
  const mocks = {
    "@/lib/enrolment": "export const enrolment=async()=>({approved:true,managed:globalThis.__gatewayTest.managed})",
    "next/server": `export const NextResponse={json:(b,o)=>Response.json(b,o)}`,
    "@/lib/staff-owner": `export const staffOwner=async()=>({userId:'actor',organizationId:'own-org',email:'admin@example.invalid'})`,
    "@/lib/console/server": `export const recordAdminEvent=async()=>{}`,
    "@/lib/supabase/server": `export function createAdminClient(){const q={select(){return q},eq(){return q},maybeSingle:async()=>({data:{id:'config',updated_at:'2026-12-29T12:00:00Z',managed_by_platform:false,public_key:'pk_test_existing',secret_key:'sk_test_private',is_enabled:true},error:null}),update(values){globalThis.__gatewayTest.writes.push(values);return q},then(resolve){resolve({error:null})}};return {from:table=>table==='cooperative_receiving_accounts'?{...q,eq(){return this},select(){return this},maybeSingle:async()=>({data:null,error:null})}:q}}`,
  };
  const { GET, POST } = await source(
    `export {GET,POST} from './app/api/cooperative/settings/paystack/route'`,
    mocks,
  );
  const d = await (await GET()).json();
  assert.equal(d.settings.has_secret_key, true);
  assert.equal(d.settings.secret_key, undefined);
  const request = (body) =>
    new Request("http://localhost/api/cooperative/settings/paystack", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  assert.equal(
    (
      await POST(
        request({
          publicKey: "pk_test_existing",
          secretKey: "",
          isEnabled: true,
        }),
      )
    ).status,
    200,
  );
  assert.equal(state.writes.length, 1);
  assert.equal(state.writes[0].secret_key, undefined);
  assert.equal((await POST(request({
    publicKey: "pk_test_updated",
    secretKey: "",
    isEnabled: true,
  }))).status, 400, "a different public key requires the matching secret");
  assert.equal(state.writes.length, 1);
  assert.equal(
    (
      await POST(
        request({
          publicKey: "pk_live_updated",
          secretKey: "",
          isEnabled: true,
        }),
      )
    ).status,
    400,
  );
  state.managed=true;
  assert.equal((await POST(request({ publicKey:"pk_test_existing",secretKey:"",isEnabled:true }))).status,403);
  assert.equal(state.writes.length,1);
  delete globalThis.__gatewayTest;
});

test("deposit verification rejects mismatched currency, amount and metadata; credits only the server-owned intent", async () => {
  const state = {
    actor: {
      userId: "actor",
      email: "admin@example.invalid",
      organizationId: "own-org",
      kind: "cooperative",
    },
    rpc: [],
    paid: {},
    intent: {
      id: crypto.randomUUID(),
      organization_id: "own-org",
      created_by: "actor",
      amount: 100,
      reference: "",
    },
  };
  state.intent.reference = "TCDEP-" + state.intent.id;
  globalThis.__depositTest = state;
  const mocks = {
    "next/server": `export const NextResponse={json:(b,o)=>Response.json(b,o)}`,
    "@/lib/console/server": `export const cooperativeActor=async()=>globalThis.__depositTest.actor;export const recordAdminEvent=async()=>{}`,
    "@/lib/cooperative-wallet": `export const paymentSettings=async()=>({secret_key:'sk_live_fixture'});export const provider=async()=>globalThis.__depositTest.paid`,
    "@/lib/supabase/server": `export function createAdminClient(){const s=globalThis.__depositTest;const q={select(){return q},eq(){return q},maybeSingle:async()=>({data:s.intent,error:null})};return {from:(table)=>{const t={select(){return t},eq(){return t},maybeSingle:async()=>({data:table==="cooperative_wallet_operations"?null:s.intent,error:null})};return t},rpc:async(name,args)=>{s.rpc.push(args);return {data:{success:true},error:null}}}}`,
  };
  const { POST } = await source(
    `export {POST} from './app/api/cooperative/wallet/verify-deposit/route'`,
    mocks,
  );
  const request = () =>
    new Request("http://localhost/api/cooperative/wallet/verify-deposit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        reference: state.intent.reference,
        organizationId: "attacker-org",
        amount: 99999,
      }),
    });
  const valid = {
    status: "success",
    domain: "live",
    fees: 100,
    id: 1234,
    reference: state.intent.reference,
    currency: "NGN",
    amount: 10000,
    metadata: {
      intent_id: state.intent.id,
      organization_id: "own-org",
      payment_type: "cooperative_wallet",
    },
  };
  for (const bad of [
    { currency: "USD" },
    { amount: 10001 },
    { metadata: { ...valid.metadata, organization_id: "other-org" } },
    { metadata: { ...valid.metadata, payment_type: "member_wallet" } },
    { status: "pending" },
  ]) {
    state.paid = { ...valid, ...bad };
    assert.equal((await POST(request())).status, 409);
  }
  assert.equal(state.rpc.length, 0);
  state.paid = valid;
  assert.equal((await POST(request())).status, 200);
  assert.equal(state.rpc[0].p_org, "own-org");
  assert.equal(state.rpc[0].p_amount, 99);
  assert.equal(state.rpc[0].p_id, state.intent.id);
  delete globalThis.__depositTest;
});
