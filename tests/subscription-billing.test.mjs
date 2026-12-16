import { test } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { build } from "esbuild";
const root = new URL("../", import.meta.url).pathname;
async function source(entry, mocks = {}) {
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
test("subscription payments activate once, preserve paid time, schedule downgrades, isolate test mode, and retain stale payments for review", async () => {
  const db = new PGlite();
  try {
    await db.exec(readFileSync(root + "tests/fixtures/schema.sql", "utf8"));
    await db.exec(
      readFileSync(
        root +
          "supabase/migrations/20261018120121_professional_admin_communications.sql",
        "utf8",
      ),
    );
    await db.exec(
      readFileSync(
        root +
          "supabase/migrations/20261019163155_verified_subscription_checkout.sql",
        "utf8",
      ),
    );
    const org = crypto.randomUUID(),
      actor = crypto.randomUUID();
    await db.query(
      "insert into auth.users(id,email) values($1,'billing@example.invalid')",
      [actor],
    );
    await db.query(
      "insert into organizations(id,name,email,cooperative_id,slug,status,subscription_plan,subscription_status,subscription_start_date,subscription_end_date)values($1::uuid,'Billing','billing@example.invalid',$1::uuid::text,$1::uuid::text,'active','basic_monthly','active',now()-interval '10 days',now()+interval '20 days')",
      [org],
    );
    const getOrg = async () =>
      (await db.query("select * from organizations where id=$1", [org]))
        .rows[0];
    async function invoice(target, kind, mode = "live", amount = 7000000) {
      const o = await getOrg(),
        id = crypto.randomUUID(),
        reference = "TCPLAN-" + id;
      await db.query(
        "insert into cooperative_subscription_invoices(id,organization_id,created_by,reference,target_plan,old_plan,old_status,old_end_date,amount_kobo,duration_days,max_members,max_admins,change_type,mode)values($1,$2,$3,$4,$5,$6,$7,$8,$9,30,500,5,$10,$11)",
        [
          id,
          org,
          actor,
          reference,
          target,
          o.subscription_plan,
          o.subscription_status,
          o.subscription_end_date,
          amount,
          kind,
          mode,
        ],
      );
      return { id, reference, mode, amount };
    }
    const settle = async (i, patch = {}) =>
      (
        await db.query(
          "select settle_cooperative_subscription($1,$2,$3,$4,$5) result",
          [
            i.reference,
            patch.provider ?? i.id,
            patch.amount ?? i.amount,
            patch.currency ?? "NGN",
            patch.mode ?? i.mode,
          ],
        )
      ).rows[0].result;
    const first = await invoice("standard_monthly", "upgrade"),
      before = await getOrg();
    await assert.rejects(settle(first, { amount: 1 }), /does not match/);
    await assert.rejects(settle(first, { currency: "USD" }), /does not match/);
    await assert.rejects(settle(first, { mode: "test" }), /does not match/);
    assert.equal((await getOrg()).subscription_plan, "basic_monthly");
    assert.equal((await settle(first)).success, true);
    const after = await getOrg();
    assert.equal(after.subscription_plan, "standard_monthly");
    assert.ok(
      Date.parse(after.subscription_end_date) -
        Date.parse(before.subscription_end_date) >=
        30 * 86400000 - 1000,
    );
    assert.equal((await settle(first)).replayed, true);
    assert.equal(
      new Date((await getOrg()).subscription_end_date).getTime(),
      new Date(after.subscription_end_date).getTime(),
    );
    assert.equal(
      (
        await db.query(
          "select count(*)::int n from subscription_change_history",
        )
      ).rows[0].n,
      1,
    );
    const testInvoice = await invoice(
      "premium_monthly",
      "upgrade",
      "test",
      10000000,
    );
    assert.equal((await settle(testInvoice)).test, true);
    assert.equal((await getOrg()).subscription_plan, "standard_monthly");
    const downgrade = await invoice(
      "basic_monthly",
      "downgrade",
      "live",
      3000000,
    );
    assert.equal((await settle(downgrade)).scheduled, true);
    assert.equal((await getOrg()).subscription_plan, "standard_monthly");
    assert.equal((await getOrg()).scheduled_subscription_plan, "basic_monthly");
    await db.query(
      "update organizations set scheduled_subscription_start=now()-interval '1 second',scheduled_subscription_end=now()+interval '30 days' where id=$1",
      [org],
    );
    await db.query("select activate_due_cooperative_subscription($1)", [org]);
    assert.equal((await getOrg()).subscription_plan, "basic_monthly");
    assert.equal((await getOrg()).scheduled_subscription_plan, null);
    const stale = await invoice("standard_monthly", "upgrade");
    await db.query(
      "update organizations set subscription_end_date=subscription_end_date+interval '1 day' where id=$1",
      [org],
    );
    assert.equal((await settle(stale)).reviewRequired, true);
    assert.equal((await getOrg()).subscription_plan, "basic_monthly");
    const failure = await invoice("standard_monthly", "upgrade");
    await db.exec(
      "create function fail_billing_history() returns trigger language plpgsql as $$begin raise exception 'forced history failure';end$$;create trigger fail_billing before insert on subscription_change_history for each row execute function fail_billing_history();",
    );
    await assert.rejects(settle(failure), /forced history failure/);
    assert.equal((await getOrg()).subscription_plan, "basic_monthly");
    assert.equal(
      (
        await db.query(
          "select status from cooperative_subscription_invoices where id=$1",
          [failure.id],
        )
      ).rows[0].status,
      "draft",
    );
    await db.exec("drop trigger fail_billing on subscription_change_history");
    await db.query("select set_config('request.jwt.claims',$1,false)", [
      '{"role":"authenticated"}',
    ]);
    await assert.rejects(
      db.query(
        "update organizations set subscription_plan='premium_monthly' where id=$1",
        [org],
      ),
      /server-managed/,
    );
    await db.query("select set_config('request.jwt.claims',$1,false)", [
      '{"role":"service_role"}',
    ]);
    await db.exec("set role service_role");
    await db.query(
      "update organizations set subscription_end_date=subscription_end_date where id=$1",
      [org],
    );
    await db.exec("reset role");
    await db.query("select set_config('request.jwt.claims','',false)");
    await db.exec("set role anon");
    await assert.rejects(
      db.query("select * from cooperative_subscription_invoices"),
      /permission denied/,
    );
    await assert.rejects(
      db.query("select cooperative_member_usage(null)"),
      /permission denied/,
    );
    await db.exec("reset role");
  } finally {
    await db.close();
  }
});
test("subscription verification requires saved provider details and never accepts arbitrary references, amounts, currency or tenant metadata", async () => {
  const id = crypto.randomUUID(),
    invoice = {
      id,
      reference: "TCPLAN-" + id,
      organization_id: "org",
      target_plan: "standard_monthly",
      amount_kobo: 7000000,
      mode: "live",
    },
    state = {
      paid: null,
      calls: [],
      mail: [],
      result: { success: true },
      purpose: "registration",
    };
  globalThis.__billingVerify = state;
  process.env.PAYSTACK_SECRET_KEY = "sk_live_fixture";
  const { verifySubscriptionPayment } = await source(
    "export {verifySubscriptionPayment} from './lib/subscription-billing'",
    {
      "@/lib/supabase/server": `export function createAdminClient(){const q={select(){return q},eq(){return q},maybeSingle:async()=>({data:{...${JSON.stringify(invoice)},purpose:globalThis.__billingVerify.purpose}})};return {from:()=>q,rpc:async(n,a)=>{globalThis.__billingVerify.calls.push(a);return {data:globalThis.__billingVerify.result}}}}`,
      "@/lib/cooperative-registration-notifications": `export async function sendConfirmedRegistration(id){const s=globalThis.__billingVerify;s.mail.push(id);if(s.fail)throw Error("delivery failure")}`,
      "@/lib/cooperative-wallet": `export const provider=async()=>globalThis.__billingVerify.paid`,
    },
  );
  const valid = {
    id: 123,
    status: "success",
    reference: invoice.reference,
    domain: "live",
    currency: "NGN",
    amount: 7000000,
    metadata: {
      payment_type: "cooperative_subscription",
      organization_id: "org",
      invoice_id: id,
      plan: "standard_monthly",
    },
  };
  for (const patch of [
    { status: "pending" },
    { amount: 1 },
    { amount: 7000001, requested_amount: 7000000, fees: 200000 },
    { amount: 7200000, requested_amount: 6000000, fees: 1200000 },
    { amount: 6999999, requested_amount: 7000000, fees: 1 },
    { amount: 7200000 },
    { currency: "USD" },
    { domain: "test" },
    { metadata: { ...valid.metadata, organization_id: "other" } },
    { metadata: { ...valid.metadata, invoice_id: "forged" } },
  ]) {
    state.paid = { ...valid, ...patch };
    await assert.rejects(
      verifySubscriptionPayment(invoice.reference, "org"),
      /not confirmed/,
    );
  }
  assert.equal(state.calls.length, 0);
  state.paid = valid;
  await verifySubscriptionPayment(invoice.reference, "org");
  assert.equal(state.calls[0].p_amount, 7000000);
  state.paid = {
    ...valid,
    amount: 7200000,
    requested_amount: 7000000,
    fees: 200000,
  };
  await verifySubscriptionPayment(invoice.reference, "org");
  assert.equal(state.calls[1].p_amount, 7000000);
  assert.equal(state.calls[1].p_provider, "123");
  await assert.rejects(
    verifySubscriptionPayment("unowned-reference"),
    /Unknown/,
  );
  assert.deepEqual(state.mail, []);
  state.result = { success: true, reviewRequired: true };
  await verifySubscriptionPayment(invoice.reference, "org");
  assert.deepEqual(state.mail, []);
  state.result = { success: true, awaitingApproval: true };
  state.purpose = "subscription";
  await verifySubscriptionPayment(invoice.reference, "org");
  assert.deepEqual(state.mail, []);
  state.purpose = "registration";
  state.fail = true;
  assert.deepEqual(
    await verifySubscriptionPayment(invoice.reference, "org"),
    state.result,
  );
  assert.deepEqual(state.mail, ["org"]);
  delete globalThis.__billingVerify;
});
test("capacity percentages include all statuses and unlimited plans stay unlimited", async () => {
  const { memberCapacity } = await source(
    "export {memberCapacity} from './lib/member-capacity'",
  );
  const u = {
    total_members: 80,
    active_members: 60,
    pending_members: 20,
    suspended_members: 0,
    rejected_members: 0,
    other_members: 0,
    admin_count: 1,
  };
  assert.equal(memberCapacity("basic_monthly", u).percentage, 80);
  assert.equal(memberCapacity("basic_monthly", u).statuses[0].percentage, 75);
  assert.equal(memberCapacity("premium_monthly", u).limit, null);
  assert.equal(memberCapacity("premium_monthly", u).percentage, null);
  assert.equal(memberCapacity("trial", u).overLimit, true);
  const { getSubscriptionLimits } = await source(
    "export {getSubscriptionLimits} from './lib/utils/subscription-access'",
  );
  assert.equal(getSubscriptionLimits("premium_monthly").maxMembers, null);
  assert.equal(getSubscriptionLimits("premium_monthly").maxAdmins, null);
});

test("subscription webhook requires the platform signature and old activation endpoint requires a cooperative login", async () => {
  const { createHmac } = await import("node:crypto");
  const state = { calls: [] };
  globalThis.__subscriptionHook = state;
  const key = "sk_live_fixture",
    raw = JSON.stringify({
      event: "charge.success",
      data: {
        reference: "TCPLAN-fixture",
        metadata: { payment_type: "cooperative_subscription" },
      },
    });
  const { subscriptionWebhook } = await source(
    "export {subscriptionWebhook} from './lib/subscription-webhook'",
    {
      "next/server": "export const NextResponse={json:Response.json}",
      "@/lib/subscription-billing": `export const platformBillingKey=()=> '${key}';export const verifySubscriptionPayment=async(ref)=>{globalThis.__subscriptionHook.calls.push(ref)}`,
    },
  );
  const req = (sig) =>
    new Request("http://localhost/api/webhooks/paystack/subscription", {
      method: "POST",
      headers: sig ? { "x-paystack-signature": sig } : {},
      body: raw,
    });
  assert.equal((await subscriptionWebhook(req())).status, 401);
  assert.equal((await subscriptionWebhook(req("invalid"))).status, 401);
  assert.equal(state.calls.length, 0);
  assert.equal(
    (
      await subscriptionWebhook(
        req(createHmac("sha512", key).update(raw).digest("hex")),
      )
    ).status,
    200,
  );
  assert.equal(state.calls[0], "TCPLAN-fixture");
  const { POST } = await source(
    "export {POST} from './app/api/subscription/verify-payment/route'",
    {
      "next/server": "export const NextResponse={json:Response.json}",
      "@/lib/console/server": "export const cooperativeActor=async()=>null",
      "@/lib/subscription-billing":
        'export const verifySubscriptionPayment=async()=>{throw Error("must not activate")}',
    },
  );
  assert.equal(
    (
      await POST(
        new Request("http://localhost/api/subscription/verify-payment", {
          method: "POST",
          body: JSON.stringify({ organizationId: "arbitrary" }),
        }),
      )
    ).status,
    401,
  );
  delete globalThis.__subscriptionHook;
});

test("subscription quotes use catalog prices, warn about feature loss, reject excess usage and never update organization entitlements", async () => {
  const state = { inserts: [], usage: { total_members: 80, admin_count: 1 } };
  globalThis.__billingQuote = state;
  process.env.PAYSTACK_SECRET_KEY = "sk_live_fixture";
  const { createSubscriptionQuote } = await source(
    "export {createSubscriptionQuote} from './lib/subscription-billing'",
    {
      "@/lib/pricing-server":
        "export const currentPricing=async()=>({prices:{basic_monthly:34500}})",
      "@/lib/supabase/server": `export function createAdminClient(){const s=globalThis.__billingQuote;return {rpc:async()=>({data:[s.usage]}),from(table){const q={select(){return q},eq(){return q},single:async()=>({data:{subscription_plan:'standard_monthly',subscription_status:'active',subscription_end_date:'2099-01-01T00:00:00Z'}}),insert(v){s.inserts.push({table,v});return Promise.resolve({error:null})}};return q}}}`,
      "@/lib/cooperative-wallet":
        'export const provider=async()=>{throw Error("quote must not charge")}',
    },
  );
  const q = await createSubscriptionQuote(
    { userId: "actor", organizationId: "org" },
    "basic_monthly",
  );
  assert.equal(q.amount_kobo, 3450000);
  await assert.rejects(
    createSubscriptionQuote(
      { userId: "actor", organizationId: "org" },
      "basic_monthly",
      "registration",
      "",
      3000000,
    ),
    /price has changed/,
  );
  assert.equal(q.change_type, "downgrade");
  assert.equal(q.effectiveStart, "2099-01-01T00:00:00Z");
  assert.ok(q.lostFeatures.includes("Advanced reports"));
  assert.ok(q.lostFeatures.includes("Member dashboard announcements"));
  assert.equal(state.inserts[0].table, "cooperative_subscription_invoices");
  assert.equal(state.inserts.length, 1);
  state.usage.total_members = 101;
  await assert.rejects(
    createSubscriptionQuote(
      { userId: "actor", organizationId: "org" },
      "basic_monthly",
    ),
    /exceeds/,
  );
  assert.equal(state.inserts.length, 1);
  await assert.rejects(
    createSubscriptionQuote(
      { userId: "actor", organizationId: "org" },
      "trial",
    ),
    /paid subscription/,
  );
  delete globalThis.__billingQuote;
});
