import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
const root = new URL("../", import.meta.url).pathname;
async function bundle(entry, mocks = {}) {
  const result = await build({
    stdin: { contents: entry, resolveDir: root, loader: "ts" },
    bundle: true,
    write: false,
    platform: "node",
    format: "esm",
    tsconfig: root + "tsconfig.json",
    plugins: [
      {
        name: "goal-mocks",
        setup(builder) {
          builder.onResolve({ filter: /.*/ }, (args) =>
            args.path in mocks ? { path: args.path, namespace: "mock" } : null,
          );
          builder.onLoad({ filter: /.*/, namespace: "mock" }, (args) => ({
            contents: mocks[args.path],
            resolveDir: root,
          }));
        },
      },
    ],
  });
  return import(
    "data:text/javascript;base64," +
      Buffer.from(result.outputFiles[0].text).toString("base64")
  );
}
test("personal savings validate money, input types, real calendar dates and explicit withdrawal rules", async () => {
  const api = await bundle("export * from './lib/savings-goal'");
  for (const value of [
    null,
    true,
    {},
    [],
    Infinity,
    NaN,
    "1e5",
    "0xFF",
    "1.001",
    "-1",
    "0",
    0,
    "10000000000000",
    "",
    " ",
  ])
    assert.equal(api.savingsAmount(value), null);
  for (const [value, expected] of [
    ["0.01", 0.01],
    ["1234.50", 1234.5],
    [100, 100],
    ["9999999999999.99", 9999999999999.99],
  ])
    assert.equal(api.savingsAmount(value), expected);
  const good = { name: " Emergency ", targetAmount: "2500.50" };
  assert.equal(api.normalizeSavingsGoal(good).plan_name, "Emergency");
  for (const patch of [
    { name: 12 },
    { description: {} },
    { name: " " },
    { name: "x".repeat(101) },
    { targetAmount: true },
    { lockUntilTarget: "false" },
    { autoDebitEnabled: true },
    { targetDate: "2026-02-30" },
    { targetDate: "2026-13-01" },
    { withdrawalDate: "2026-10-20T00:00:00Z" },
  ])
    assert.throws(() => api.normalizeSavingsGoal({ ...good, ...patch }));
  assert.equal(
    api.normalizeSavingsGoal({
      plan_name: "Legacy",
      target_amount: 100,
      withdrawal_date: "2028-02-29",
      lock_until_target: true,
    }).withdrawal_date,
    "2028-02-29",
  );
  assert.equal(api.savingsDay(new Date("2026-10-20T23:30:00Z")), "2026-10-21");
  assert.match(api.savingsReleaseTerms(true, "2030-01-01"), /both/);
});
test("both creation routes share tenant ownership, zero funding, retry replay and conflict protection", async () => {
  const state = {
    rows: [],
    inserts: 0,
    queries: [],
    session: { memberId: "member-a", organizationId: "org-a" },
  };
  globalThis.__goalCreation = state;
  try {
    const { canonical, legacy } = await bundle(
      "export { POST as canonical } from './app/api/member/savings/route'; export { POST as legacy } from './app/api/member/savings-plans/route'",
      {
        "next/server":
          "export const NextResponse = {json:(body, options)=>Response.json(body,options)}",
        "@/lib/member-auth":
          "export const getMemberSession=async()=>globalThis.__goalCreation.session",
        "@/lib/supabase/server": `export function createAdminClient(){return {from(table){
          if(table!=="savings_plans")throw Error(table);
          const s=globalThis.__goalCreation;let filters={}, inserted;
          const q={select(){return q},eq(k,v){filters[k]=v;return q},
            async maybeSingle(){s.queries.push({...filters});return {data:s.rows.find(row=>Object.entries(filters).every(([key,value])=>row[key]===value))||null,error:null}},
            insert(row){inserted=row;return q},
            async single(){if(s.rows.some(row=>row.id===inserted.id))return {data:null,error:{code:"23505"}};const row={...inserted};s.rows.push(row);s.inserts++;return {data:row,error:null}}};
          return q;
        }}}`,
      },
    );
    assert.equal(canonical, legacy);
    const reference = crypto.randomUUID();
    const payload = {
      name: "Goal",
      targetAmount: "500.01",
      withdrawalDate: "2099-01-01",
      lockUntilTarget: true,
    };
    const request = (body, key = reference) =>
      new Request("http://localhost/api/member/savings", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": key },
        body: JSON.stringify(body),
      });
    let response = await canonical(
      request({
        ...payload,
        member_id: "attacker",
        organization_id: "other",
        current_amount: 99999,
      }),
    );
    assert.equal(response.status, 200);
    const created = (await response.json()).plan;
    assert.equal(created.current_amount, 0);
    assert.equal(created.member_id, "member-a");
    assert.equal(created.organization_id, "org-a");
    assert.equal(created.auto_debit_enabled, false);
    state.rows[0].current_amount = 200;
    response = await legacy(
      request({
        plan_name: "Goal",
        target_amount: "500.01",
        withdrawal_date: "2099-01-01",
        lock_until_target: true,
      }),
    );
    assert.equal(response.status, 200);
    assert.equal((await response.json()).plan.current_amount, 200);
    assert.equal(state.inserts, 1);
    assert.equal(
      (await canonical(request({ ...payload, targetAmount: 700 }))).status,
      409,
    );
    assert.equal((await canonical(request(payload, "invalid"))).status, 400);
    assert.equal(
      (
        await canonical(
          request(
            { ...payload, withdrawalDate: "2001-01-01" },
            crypto.randomUUID(),
          ),
        )
      ).status,
      400,
    );
    assert.equal(state.inserts, 1);
    state.session = { memberId: "member-b", organizationId: "org-b" };
    response = await canonical(request(payload));
    assert.notEqual(response.status, 200);
    assert.equal((await response.json()).plan, undefined);
    assert.equal(state.inserts, 1);
    state.session = null;
    const queryCount = state.queries.length;
    assert.equal((await canonical(request(payload))).status, 401);
    assert.equal(state.queries.length, queryCount);
  } finally {
    delete globalThis.__goalCreation;
  }
});
