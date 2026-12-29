import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
const mocks = {
  "@/lib/staff-owner":
    "export const staffOwner=async()=>globalThis.__reports.actor",
  "@/lib/console/server":
    "export const recordAdminEvent=async(...args)=>globalThis.__reports.audit.push(args[2])",
  "@/lib/cooperative-wallet":
    "export const walletMode=async()=>globalThis.__reports.mode",
  "@/lib/supabase/server":
    "export const createAdminClient=()=>globalThis.__reports.db",
};
const { outputFiles } = await build({
  stdin: {
    contents:
      'export * from "./lib/reporting/load";export * from "./lib/reporting/records";export * from "./lib/reporting/export"',
    resolveDir: process.cwd(),
    loader: "ts",
  },
  bundle: true,
  write: false,
  format: "esm",
  platform: "node",
  plugins: [
    {
      name: "mocks",
      setup(b) {
        b.onResolve({ filter: /.*/ }, (a) =>
          a.path in mocks ? { path: a.path, namespace: "mock" } : null,
        );
        b.onLoad({ filter: /.*/, namespace: "mock" }, (a) => ({
          contents: mocks[a.path],
        }));
      },
    },
  ],
});
const r = await import(
  "data:text/javascript;base64," +
    Buffer.from(outputFiles[0].contents).toString("base64")
);
const base = {
  created_at: "2026-11-30T23:30:00Z",
  organization_id: "ours",
  member_id: "m1",
  status: "completed",
};
function setup() {
  const tables = {
    members: [
      {
        ...base,
        id: "m1",
        member_id: "MEM01",
        full_name: ' +SUM(3,4)"',
        email: "member@example.invalid",
        phone: "08012345678",
        status: "active",
        password_hash: "never include",
      },
      {
        ...base,
        id: "m2",
        organization_id: "elsewhere",
        member_id: "MEM02",
        full_name: "Unrelated member",
      },
    ],
    test_wallet_entries: [
      {
        ...base,
        id: "e",
        amount: 100,
        provider_fee: 1.13,
        reference: "deposit",
      },
      {
        ...base,
        id: "o",
        member_id: null,
        amount: 500,
        provider_fee: 0,
        reference: "operating",
      },
    ],
    test_wallet_operations: [
      {
        ...base,
        id: "t",
        kind: "transfer",
        amount: 5.05,
        reference: "cross-wallet",
      },
    ],
    test_savings_movements: [
      { ...base, id: "s", action: "deposit", amount: 20 },
    ],
    test_program_movements: [
      { ...base, reference: "p", action: "withdraw", amount: 1.01 },
    ],
    member_wallets: [{ ...base, id: "w", balance: 12 }],
    cooperative_wallets: [{ ...base, id: "cw" }],
    transactions: [
      {
        ...base,
        id: "1",
        wallet_id: "w",
        transaction_type: "deposit",
        amount: 12,
      },
      {
        ...base,
        id: "2",
        wallet_id: "cw",
        transaction_type: "deposit",
        amount: 400,
      },
      {
        ...base,
        id: "3",
        wallet_id: "w",
        transaction_type: "deposit",
        amount: 100,
        status: "pending",
      },
      {
        ...base,
        id: "4",
        wallet_id: "w",
        transaction_type: "loan_repayment",
        amount: 5,
        status: "failed",
      },
    ],
    loans: [
      { ...base, id: "l", status: "active", loan_amount: 150, balance: 99 },
    ],
  };
  const state = (globalThis.__reports = {
    tables,
    mode: "test",
    audit: [],
    actor: {
      organizationId: "ours",
      organization: {
        status: "active",
        subscription_plan: "standard_annual",
        subscription_status: "active",
        subscription_end_date: "2099-01-01",
      },
    },
    access: [],
    db: {
      from(table) {
        state.access.push(table);
        let matches = tables[table],
          cursor;
        return {
          select() {
            return this;
          },
          eq(k, v) {
            assert.equal(k, "organization_id");
            assert.equal(v, "ours");
            matches = matches.filter((x) => x[k] === v);
            return this;
          },
          order(k) {
            cursor = k;
            return this;
          },
          limit() {
            return this;
          },
          gt(k, v) {
            assert.equal(k, cursor);
            matches = matches.filter((x) => x[k] > v);
            return this;
          },
          then(cb) {
            cb(state.offline ? { error: true } : { data: matches.slice(0, 1) });
          },
        };
      },
    },
  });
  return state;
}
test("test wallets use net deposits and both savings ledgers, excluding operating entries", async () => {
  const s = setup(),
    data = await r.loadRecords("ours", { loans: true });
  assert.equal(data.balances.get("m1"), 84.93);
  assert.equal(data.entries.length, 6);
  assert.equal(s.access.includes("transactions"), false);
  const summary = r.summary(data, r.period("2026-12-01", "2026-12-01"));
  assert.equal(summary.stats.deposits, 98.87);
  assert.equal(summary.stats.completed, 4);
  assert.equal(summary.savingsIn, 20);
  assert.equal(summary.savingsOut, 1.01);
  assert.equal(summary.trend[0].saved, 20);
  assert.equal(summary.trend[0].released, 1.01);
  assert.equal(summary.trend[0].applications, 1);
  assert.equal(summary.weekdays.find(d=>d.name==="Tue").count,4);
  const exported=r.exportRows(data, r.period("2026-12-01","2026-12-01"), "summary");
  assert.deepEqual(exported.find(row=>row[0]==="2026-12-01"),["2026-12-01",98.87,0,20,1.01,1,1,1]);
  assert.equal(exported.find(row=>row[0]==="Net savings movement (NGN)")[1],18.99);
  assert.equal(summary.stats.outstanding, 99);
  assert.equal(summary.trend[0].registrations, 1);
  assert.equal(r.summary(data, r.period("", "2026-11-30")).stats.deposits, 0);
});
test("live entries use actual wallet ownership, ignore pending/failed payments and page past server caps", async () => {
  const s = setup();
  s.mode = "live";
  const data = await r.loadRecords("ours");
  assert.equal(data.entries.length, 4);
  assert.equal(data.balances.get("m1"), 12);
  const { stats } = r.summary(data, r.period());
  assert.equal(stats.deposits, 12);
  assert.equal(stats.repayments, 0);
  assert.equal(stats.pending, 1);
  assert.ok(s.access.every((t) => !t.startsWith("test_")));
  s.offline = true;
  await assert.rejects(() => r.loadRecords("ours"), /unavailable/);
});
test("only completed savings actions on the member wallet appear on the charts", async () => {
  const s=setup();
  s.mode="live";
  const tx={...base,wallet_id:"w",transaction_type:"transfer",savings_action:"savings_deposit",amount:12.34};
  s.tables.transactions.push(
    {...tx,id:"5"},
    {...tx,id:"6",savings_action:null},
    {...tx,id:"7",transaction_type:"contribution",programme_action:"withdraw",amount:4.01},
    {...tx,id:"8",wallet_id:"cw"},
    {...tx,id:"9",status:"pending"},
    {...tx,id:"a",status:"failed"},
    {...tx,id:"b",transaction_type:"savings_deposit",amount:0.01},
  );
  const data=await r.loadRecords("ours");
  const result=r.summary(data,r.period("2026-12-01","2026-12-01"));
  assert.equal(result.savingsIn,12.35);
  assert.equal(result.savingsOut,4.01);
  assert.equal(result.stats.deposits,12);
  assert.equal(result.stats.completed,5);
});
test("exports require an active owner and plan, validate dates and mode, and fail closed", async () => {
  const s = setup(),
    download = (q = "") =>
      r.downloadRecords(new Request("https://local.invalid/?" + q), "members");
  const actor = s.actor;
  s.actor = null;
  assert.equal((await download()).status, 403);
  s.actor = actor;
  actor.organization.subscription_plan = "basic_monthly";
  assert.equal((await download()).status, 403);
  actor.organization.subscription_plan = "premium_annual";
  actor.organization.subscription_end_date = "2020-01-01";
  assert.equal((await download()).status, 403);
  assert.equal((await download("from=2026-02-30")).status, 400);
  assert.equal((await download("from=2026-12-19&to=2026-12-01")).status, 400);
  assert.equal(s.access.length, 0);
  actor.organization.subscription_end_date = "2099-01-01";
  assert.equal((await download("mode=live")).status, 409);
  s.offline = true;
  assert.equal((await download()).status, 503);
});
test("full CSV escapes formulas and quotes, excludes private fields and other cooperatives, and logs export", async () => {
  const s = setup();
  const res = await r.downloadRecords(
    new Request("https://local.invalid/?organization_id=elsewhere"),
    "report",
  );
  assert.equal(res.status, 200);
  assert.match(res.headers.get("cache-control"), /no-store/);
  const csv = await res.text();
  assert.match(csv, /' \+SUM\(3,4\)""/);
  assert.match(csv, /'08012345678/);
  assert.match(csv, /84\.93/);
  assert.doesNotMatch(csv, /Unrelated member|never include|password_hash/);
  assert.deepEqual(s.audit, ["reports.export"]);
  assert.equal(
    r.csv([["=A1", "-2", "@cmd", 5, 'a,"b"']]),
    '\ufeff"\'=A1","\'-2","\'@cmd",5,"a,""b"""\r\n',
  );
});

test("dashboard savings match the current wallet and exclude simulated enrolments in live mode", async () => {
  const { db, tables, access } = setup();
  tables.savings_plans = [
    { ...base, id: "a", current_amount: 2.1 },
    { ...base, id: "b", current_amount: 4.21 },
  ];
  tables.member_program_enrollments = [
    { ...base, id: "a", enrolled_amount: 40, financial_mode: "test" },
    { ...base, id: "b", enrolled_amount: 7.02, financial_mode: "live" },
  ];
  assert.equal(
    await r.personalSavings(db, "ours", {
      mode: "test",
      wallet: { member_savings_funds: 100.01 },
    }),
    100.01,
  );
  assert.deepEqual(access, []);
  await assert.rejects(
    r.personalSavings(db, "ours", { mode: "test", wallet: {} }),
  );
  assert.equal(
    await r.personalSavings(db, "ours", { mode: "live", wallet: {} }),
    6.31,
  );
  assert.equal(await r.liveProgrammeSavings(db, "ours"), 7.02);
});
