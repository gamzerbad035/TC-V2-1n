import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
const out = await build({
  entryPoints: ["lib/operations/register.ts"],
  write: false,
  bundle: true,
  format: "esm",
});
const { register, parseMoney, allocate } = await import(
  "data:text/javascript;base64," +
    Buffer.from(out.outputFiles[0].text).toString("base64")
);
const uid = () => crypto.randomUUID();
const [org, owner, a, b, c, other, outsider] = Array.from({ length: 7 }, uid);
const people = [a, b, c].map((id, i) => ({
  id,
  name: "Member " + i,
  code: "MEM-" + i,
  active: true,
}));
const context = (history, actor = owner) => ({
  actor,
  role: actor === owner ? "owner" : "member",
  people,
  mode: "live",
  legacy: 0,
  history,
});
function fixture() {
  const history = [];
  const book = (actor) => register(context(history, actor));
  const add = (kind, body = {}, actor = owner) => {
    const entry = book(actor).prepare(
      { kind, ...body },
      new Date("2027-01-01T12:00:00Z"),
    );
    const request_id = uid();
    history.push({
      ...entry,
      seq: history.length + 1,
      request_id,
      created_at: "2027-01-01T12:00:00Z",
    });
    return request_id;
  };
  return { add, view: (actor) => book(actor).view(), history };
}
const meeting = {
  title: "Annual general meeting",
  venue: "Main hall",
  resolution: "Approve the proposed distribution.",
  date: "2027-01-01T13:00",
  quorum: "2",
  threshold: "51",
};
test("strict kobo parsing and share-weighted allocations conserve every kobo", () => {
  assert.equal(parseMoney("0.01"), 1);
  for (const n of ["1.111", "-1", "0", "1e5", "NaN", "1,000", "Infinity"])
    assert.throws(() => parseMoney(n));
  for (let total = 1; total < 200; total++) {
    const weights = [
      { member: a, units: 6 },
      { member: b, units: 7 },
      { member: c, units: 1 },
    ];
    const rows = allocate(total, weights);
    assert.equal(
      rows.reduce((n, x) => n + x.amount, 0),
      total,
    );
    assert.deepEqual(rows, allocate(total, weights.reverse()));
  }
});
test("monthly obligations, partial contributions, revocation and payroll reconciliation", () => {
  const { view, add } = fixture(),
    parent = add("cycle", { month: "2027-02", amount: "5000" });
  assert.throws(() => add("cycle", { month: "2027-02", amount: "3000" }));
  assert.equal(view().dues.length, 3);
  assert.equal(view(a).dues.length, 1);
  const receipt = { parent, member: a, amount: "2000", reference: "Ref01" };
  add("receipt", receipt);
  assert.throws(() => add("receipt", receipt));
  assert.throws(() =>
    add("payroll", { ...receipt, reference: "REF02", amount: "3000" }),
  );
  assert.throws(() => add("consent", { parent }));
  add("consent", { parent, member: b }, a);
  assert.ok(view(a).dues[0].authorised);
  assert.equal(view(b).dues[0].authorised, false);
  assert.throws(() => add("receipt", { ...receipt, reference: "REF02" }));
  add("revoke", { parent }, a);
  assert.throws(() =>
    add("payroll", { ...receipt, amount: "3000", reference: "REF03" }),
  );
  add("consent", { parent }, a);
  assert.throws(() => add("payroll", { ...receipt, reference: "REF02" }));
  add("payroll", { ...receipt, amount: "3000", reference: "REF03" });
  assert.equal(view(a).dues[0].balance, 0);
  assert.equal(view().surplus, 0);
  assert.throws(() => add("consent", { parent }, a));
  assert.throws(() => add("receipt", { ...receipt, reference: "REF04" }));
});
test("restricted welfare reserves, member privacy and external settlement", () => {
  const { add, view } = fixture();
  add("gift", { member: a, amount: "5000", reference: "WF01" });
  const parent = add("claim", { amount: "4000", reason: "private request" }, b),
    second = add("claim", { amount: "2000", reason: "Help needed" }, c);
  assert.throws(() => add("accept", { parent, reason: "OK amount" }, a));
  assert.throws(() => add("settle", { parent, reference: "PAY1" }));
  add("accept", { parent, reason: "Reviewed" });
  assert.equal(view().available, 100000);
  assert.throws(() => add("accept", { parent: second, reason: "Test" }));
  add("decline", { parent: second, reason: "Insufficient fund" });
  add("settle", { parent, reference: "PAY1" });
  assert.throws(() => add("settle", { parent, reference: "PAY2" }));
  assert.equal(view(b).claims[0].status, "Paid");
  assert.equal(view(c).claims[0].status, "Declined");
  assert.doesNotMatch(
    JSON.stringify(view(a)),
    /private request|Insufficient fund/,
  );
  assert.equal(view(a).balances, null);
  assert.equal(view().balances.bank, 100000);
  assert.throws(() =>
    add("expense", { amount: "100", reason: "Supplies", reference: "TEST" }),
  );
});
test("AGM freezes a proposal, requires check-in and quorum, hides open choices and posts only once", () => {
  const { add, view } = fixture();
  add("price", { amount: "1000" });
  assert.throws(() => add("price", { amount: "500" }));
  add("issue", { member: a, units: "3", reference: "SH1" });
  add("issue", { member: b, units: "1", reference: "SH2" });
  assert.throws(() =>
    add("expense", {
      amount: "20",
      reference: "EX1",
      reason: "Protected capital",
    }),
  );
  assert.throws(() =>
    add("issue", { member: outsider, units: "1", reference: "SHX" }),
  );
  add("income", { amount: "10000", reference: "INC", reason: "Trade income" });
  add("expense", { amount: "2000", reference: "EXP", reason: "Rent paid" });
  const parent = add("meeting", meeting);
  assert.throws(() =>
    add("proposal", { parent, amount: "9000", reason: "Too high" }),
  );
  add("proposal", { parent, amount: "6000", reason: "Annual dividend" });
  assert.equal(view().surplus, 200000);
  assert.equal(view(a).meetings[0].allocations[0].amount, 450000);
  add("issue", { member: c, units: "2", reference: "SH4" });
  assert.equal(view(c).meetings[0].allocations.length, 0);
  assert.throws(() =>
    add("dividend", { member: a, parent, reference: "DIV1" }),
  );
  add("open", { parent });
  assert.throws(() => add("vote", { parent, choice: "Yes" }, a));
  for (const actor of [a, b]) {
    add("attend", { parent }, actor);
    add("vote", { parent, choice: "Yes" }, actor);
  }
  assert.throws(() => add("vote", { parent, choice: "No" }, a));
  assert.equal(view().meetings[0].yes, 0);
  assert.equal(view(b).meetings[0].myVote, "Yes");
  assert.equal(
    view().history.some((x) => x.kind === "vote"),
    false,
  );
  add("close", { parent, minutes: "Two votes in favour." });
  assert.equal(view().meetings[0].phase, "Passed");
  assert.equal(view().balances.payable, -600000);
  assert.throws(() => add("close", { parent, minutes: "Repeat" }));
  add("dividend", { member: a, parent, reference: "DIV1" });
  assert.throws(() =>
    add("dividend", { member: a, parent, reference: "DIV2" }),
  );
  assert.equal(view().balances.payable, -150000);
  assert.equal(
    Object.values(view().balances).reduce((n, x) => n + x, 0),
    0,
  );
  assert.equal(view(b).shares.length, 1);
  assert.equal(
    view(b).history.some((x) => x.ref === "DIV1"),
    false,
  );
});
test("AGM abstentions count for quorum and never create a majority on their own",()=>{
  for(const choice of ["Yes","Abstain"]){
    const {add,view}=fixture();
    const parent=add("meeting",{...meeting,threshold:"75"});
    add("open",{parent});
    for(const actor of [a,b]){
      add("attend",{parent},actor);
      add("vote",{parent,choice:actor===a?choice:"Abstain"},actor);
    }
    assert.equal(view().meetings[0].cast,2);
    add("close",{parent,minutes:"Meeting minutes recorded."});
    assert.equal(view().meetings[0].phase,choice==="Yes"?"Passed":"Failed");
    assert.throws(()=>add("attend",{parent},c));
  }
});
test("failed votes, cancellations and no quorum release the reservation. Corrections preserve history", () => {
  const { add, view } = fixture();
  add("price", { amount: "50" });
  add("issue", { member: a, units: "1", reference: "AAA" });
  const income = add("income", {
    amount: "500",
    reference: "INC",
    reason: "Sample income",
  });
  for (const outcome of ["Cancelled", "Failed", "No quorum"]) {
    const parent = add("meeting", meeting);
    add("proposal", { parent, amount: "200", reason: "Member distribution" });
    assert.throws(() =>
      add("reverse", { parent: income, reason: "Correction" }),
    );
    if (outcome === "Cancelled")
      add("cancel", { parent, reason: "Venue closed" });
    else {
      add("open", { parent });
      add("attend", { parent }, a);
      add("vote", { parent, choice: "Yes" }, a);
      if (outcome === "Failed") {
        add("attend", { parent }, b);
        add("vote", { parent, choice: "No" }, b);
      }
      add("close", { parent, minutes: "Minutes recorded." });
    }
    assert.equal(view().meetings[0].phase, outcome);
    assert.equal(view().surplus, 50000);
    assert.equal(view().balances.payable, 0);
  }
  add("reverse", { parent: income, reason: "Correction" });
  assert.throws(() => add("reverse", { parent: income, reason: "Repeat" }));
  assert.equal(view().surplus, 0);
});
test("Postgres enforces tenant, role, mode, ledger pairing, replay, sequence and immutability", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  const read = (f) => readFileSync(f, "utf8");
  await db.exec(read("tests/fixtures/schema.sql"));
  await db.exec(read("tests/fixtures/triggers.sql"));
  for (const file of readdirSync("supabase/migrations").sort())
    await db.exec(read("supabase/migrations/" + file));
  await db.exec(read("scripts/coop_operations.sql"));
  await db.exec(`insert into auth.users(id,email) values('${owner}','owner@example.invalid');
 insert into organizations(id,name,email,slug,cooperative_id,status,subscription_plan,subscription_status,subscription_end_date)
 values('${org}','Example','coop@example.invalid','example','EX','active','standard_monthly','active','2099-01-01'),
 ('${other}','Other','other@example.invalid','other','OT','active','standard_monthly','active','2099-01-01');
 insert into organization_admins(organization_id,user_id,email,full_name,status) values('${org}','${owner}','owner@example.invalid','Owner','active');
 insert into members(id,organization_id,member_id,full_name,email,status,phone) values
 ('${a}','${org}','A01','One','one@example.invalid','active','08000000001'),
 ('${outsider}','${other}','A02','Two','two@example.invalid','active','08000000002');
 set role service_role;`);
  const run = async (
    entry,
    seq = 0,
    id = uid(),
    actor = owner,
    mode = "live",
    role = "owner",
    tenant = org,
  ) =>
    (
      await db.query(
        "select public.record_coop_operation($1,$2,$3,$4,$5,$6,$7) result",
        [tenant, mode, actor, role, seq, id, JSON.stringify(entry)],
      )
    ).rows[0].result;
  const id = uid(),
    price = register(context([])).prepare({ kind: "price", amount: "1000" });
  assert.equal((await run(price, 0, id)).replayed, false);
  assert.equal((await run(price, 0, id)).replayed, true);
  await assert.rejects(run(price, 0), /Records changed/);
  await assert.rejects(run(price, 1, uid(), owner, "test"), /mode changed/);
  await assert.rejects(
    run(price, 1, uid(), owner, "live", "owner", other),
    /Owner/,
  );
  await assert.rejects(
    run(price, 1, uid(), a, "live", "member"),
    /Member action/,
  );
  const cycle = {
    ...price,
    kind: "cycle",
    details: { month: "2027-01", roster: [a] },
  };
  await assert.rejects(
    run({ ...cycle, details: { ...cycle.details, roster: [outsider] } }, 1),
    /membership list/,
  );
  const parent = uid();
  await run(cycle, 1, parent);
  const consent = {
    ...price,
    kind: "consent",
    member_id: a,
    parent_id: parent,
  };
  await run(consent, 2, uid(), a, "live", "member");
  const issue = {
    ...price,
    kind: "issue",
    debit: "bank",
    credit: "shares",
    member_id: a,
    reference: "SH1",
    details: { units: 1 },
  };
  await assert.rejects(
    run({ ...issue, member_id: outsider }, 3),
    /Active member/,
  );
  await assert.rejects(
    run({ ...issue, credit: "income" }, 3),
    /Invalid journal/,
  );
  await run(issue, 3);
  await assert.rejects(run(issue, 4), /Duplicate/);
  const session = uid(),
    common = { ...price, amount: 0, parent_id: session, details: {} };
  await run(
    { ...price, kind: "meeting", amount: 0, details: { roster: [a] } },
    4,
    session,
  );
  await run({ ...common, kind: "open" }, 5);
  const attend = { ...common, kind: "attend", member_id: a },
    vote = { ...attend, kind: "vote", details: { choice: "Yes" } };
  const asMember = (entry, n) => run(entry, n, uid(), a, "live", "member");
  await assert.rejects(asMember(vote, 6), /Check in/);
  await asMember(attend, 6);
  await run({ ...issue, reference: "SH2" }, 7);
  await asMember(vote, 7);
  await assert.rejects(asMember(vote, 7), /Duplicate/);
  await assert.rejects(run({ ...common, kind: "close" }, 8), /Records changed/);
  await run({ ...common, kind: "close" }, 9);
  await assert.rejects(asMember(vote, 7), /Voting is not open/);
  await assert.rejects(
    db.exec("delete from coop_operations"),
    /permission denied/,
  );
  await db.exec("reset role;set role authenticated;");
  await assert.rejects(
    db.query("select * from coop_operations"),
    /permission denied/,
  );
  await assert.rejects(run(price, 4), /permission denied/);
});

test("new advanced activities are separate from core accounts and exit rights", async () => {
  const { outputFiles } = await build({
    entryPoints: ["lib/operations/model.ts"],
    write: false,
    bundle: true,
    format: "esm",
  });
  const { advancedOperation } = await import(
    "data:text/javascript;base64," +
      Buffer.from(outputFiles[0].text).toString("base64")
  );
  for (const kind of [
    "claim",
    "gift",
    "meeting",
    "proposal",
    "consent",
    "payroll",
  ])
    assert.equal(advancedOperation(kind), true);
  for (const kind of [
    "price",
    "issue",
    "receipt",
    "cycle",
    "revoke",
    "income",
    "expense",
    "reverse",
    "settle",
    "close",
  ])
    assert.equal(advancedOperation(kind), false);
});
