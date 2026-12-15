import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
async function bundle(contents, mocks = {}) {
  const r = await build({
    stdin: { contents, resolveDir: process.cwd(), loader: "ts" },
    platform: "node",
    bundle: true,
    format: "esm",
    write: false,
    plugins: [
      {
        name: "fixtures",
        setup(b) {
          b.onResolve({ filter: /.*/ }, (a) =>
            a.path in mocks ? { path: a.path, namespace: "fixture" } : null,
          );
          b.onLoad({ filter: /.*/, namespace: "fixture" }, (a) => ({
            contents: mocks[a.path],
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
test("registration and renewal discounts are scoped, cannot stack or alter issued invoices and are private", async () => {
  const db = new PGlite();
  try {
    for (const f of [
      "tests/fixtures/schema.sql",
      ...[
        "20261018120121_professional_admin_communications",
        "20261019163155_verified_subscription_checkout",
        "20261024142011_notification_email_delivery",
        "20261215120000_workspace_engagement",
      ].map((n) => "supabase/migrations/" + n + ".sql"),
    ])
      await db.exec(readFileSync(f, "utf8"));
    const query = async (plan, code = "", purpose = "registration") =>
      (
        await db.query(
          "select amount_kobo::int as amount from engagement_price($1,3000000,$2,$3)",
          [plan, purpose, code],
        )
      ).rows[0]?.amount;
    const insert = async (cfg) =>
      db.query(
        "insert into engagement_campaigns(kind,title,body,audience,starts_at,ends_at,config) values('discount','New','', 'all',now()-interval '1 hour',now()+interval '1 day',$1)",
        [
          JSON.stringify({
            plan: "basic_monthly",
            purpose: "registration",
            unit: "percent",
            value: 10,
            ...cfg,
          }),
        ],
      );
    await insert({});
    await insert({ unit: "naira", value: 2000 });
    await insert({ code: "WELCOME", value: 15 });
    assert.equal(await query("basic_monthly"), undefined);
    await db.exec("update engagement_campaigns set active=true");
    assert.equal(await query("basic_monthly"), 2700000);
    assert.equal(await query("basic_monthly", "welcome"), 2550000);
    assert.equal(await query("basic_monthly", "other"), undefined);
    assert.equal(await query("basic_monthly", "", "subscription"), undefined);
    assert.equal(await query("standard_monthly"), undefined);
    await db.exec("update engagement_campaigns set ends_at=now()");
    assert.equal(await query("basic_monthly"), undefined);
    assert.equal(
      (await db.query("select reminders from engagement_settings")).rows[0]
        .reminders,
      false,
    );
    assert.equal(
      (await db.query("select * from engagement_totals()")).rows.length,
      3,
    );
    await db.exec("set role authenticated");
    await assert.rejects(query("basic_monthly"), /permission denied/);
    await assert.rejects(
      db.query("select * from engagement_preferences"),
      /permission denied/,
    );
    await assert.rejects(
      db.query("select * from inbox_state"),
      /permission denied/,
    );
  } finally {
    await db.close();
  }
});
test("reminders use WAT calendar dates and stop on renewals or scheduled changes", async () => {
  const { reminderDay, matchesAudience, campaignInput } = await bundle(
    'export * from "./lib/engagement"',
  );
  const t = Date.parse("2026-12-01T23:30Z"),
    plan = {
      subscription_status: "active",
      subscription_plan: "basic_monthly",
      subscription_end_date: "2026-12-09T01:00Z",
    };
  assert.equal(reminderDay(plan, t), 7);
  assert.equal(
    reminderDay({ ...plan, scheduled_subscription_plan: "standard_annual" }, t),
    null,
  );
  assert.equal(reminderDay({ ...plan, subscription_plan: "trial" }, t), null);
  assert.equal(
    reminderDay({ ...plan, subscription_plan: "trial" }, t + 4 * 86400000),
    3,
  );
  assert.equal(
    reminderDay(
      { ...plan, subscription_plan: "basic_annual" },
      t - 23 * 86400000,
    ),
    30,
  );
  assert.equal(
    reminderDay({ ...plan, subscription_status: "expired" }, t + 8 * 86400000),
    -1,
  );
  assert.equal(
    reminderDay({ ...plan, subscription_status: "paused" }, t),
    null,
  );
  assert.equal(matchesAudience("basic", plan), true);
  assert.equal(matchesAudience("standard", plan), false);
  const c = {
    title: "Welcome",
    body: "",
    kind: "discount",
    audience: "all",
    starts_at: "2026-01-01",
    ends_at: "2099-01-01",
    config: {
      unit: "percent",
      value: 10,
      plan: "all",
      code: "",
      purpose: "all",
    },
  };
  assert.equal(campaignInput(c).config.value, 10);
  assert.throws(() =>
    campaignInput({ ...c, config: { ...c.config, value: 100 } }),
  );
  assert.throws(() =>
    campaignInput({
      ...c,
      kind: "popup",
      body: "x",
      config: { cta: "javascript:alert()" },
    }),
  );
});
test("direct staff monitoring requests reject Basic, trial and expired plans before reading staff activity", async () => {
  const { GET } = await bundle(
    'export {GET} from "./app/api/cooperative/staff/activity/route"',
    {
      "next/server": "export const NextResponse=Response",
      "@/lib/staff-owner":
        "export const staffOwner=async()=>({organization:globalThis.__monitorOrg})",
      "@/lib/staff-workspace":
        "export async function staffWorkspace(){return {ok:true}}",
    },
  );
  for (const [plan, end, status] of [
    ["trial", "2099-01-01", 403],
    ["basic_annual", "2099-01-01", 403],
    ["standard_monthly", "2020-01-01", 403],
    ["premium_monthly", "2099-01-01", 200],
  ]) {
    globalThis.__monitorOrg = {
      subscription_plan: plan,
      status: "active",
      subscription_status: "active",
      subscription_end_date: end,
    };
    assert.equal(
      (
        await GET(
          new Request("https://example.invalid/api/cooperative/staff/activity"),
        )
      ).status,
      status,
    );
  }
  delete globalThis.__monitorOrg;
});
test("a disabled scheduler or unauthorised request sends no mail, active schedules honour consent and deduplicate", async () => {
  const old = process.env.CRON_SECRET;
  process.env.CRON_SECRET = "cron-fixture";
  const calls = [],
    sent = new Set();
  const state = (globalThis.__engage = {
    termEnd: new Date(Date.now()+86400000).toISOString(),
    enabled: false,
    consent: false,
    send: async (d) => {
      if (!sent.has(d.key)) calls.push(d);
      sent.add(d.key);
      return true;
    },
  });
  try {
    const { GET } = await bundle(
      'export {GET} from "./app/api/cron/engagement/route"',
      {
        "@/lib/console/server":
          "export const consoleSettings=async()=>({email_broadcasts_enabled:true})",
        "@/lib/cooperative-registration-notifications":
          "export const primaryRegistrationEmail=async()=> 'owner@example.invalid'",
        "@/lib/cooperative-portal-url":
          "export const cooperativePortalUrl=async()=> 'https://example.invalid/subscription'",
        "@/lib/auth-input":
          "export const siteUrl=()=> 'https://example.invalid'",
        "@/lib/notification-email":
          "export const sendTrackedNotification=d=>globalThis.__engage.send(d);export const notificationEmail=()=>({html:'fixture'})",
        "@/lib/supabase/server": `export function createAdminClient(){return {from(table){
 const s=globalThis.__engage
 const org={id:'org',name:'Example',status:'active',subscription_status:'active',subscription_plan:'basic_monthly',subscription_end_date:s.termEnd}
 const q={select:()=>q,order:()=>q,in:()=>q,eq:()=>q,lte:()=>q,gte:()=>q,gt:()=>q,is:()=>q,range:()=>q,
 single:async()=>({data:{reminders:s.enabled}}),
 maybeSingle:async()=>({data:table==='notification_email_deliveries'||table==='engagement_preferences'&&!s.consent?null:org}),
 then:resolve=>resolve({data:table==='organizations'?[org]:table==='engagement_preferences'?[{organization_id:'org',token:'token',organizations:org,email:'optin@example.invalid'}]:[{kind:'newsletter',id:'issue',audience:'basic',title:'Hello',body:'World'}]})}
 return q}}}`,
      },
    );
    const run = () =>
      GET(
        new Request("https://example.invalid", {
          headers: { authorization: "Bearer cron-fixture" },
        }),
      );
    assert.equal(
      (await GET(new Request("https://example.invalid"))).status,
      401,
    );
    assert.equal((await run()).status, 200);
    assert.equal(calls.length, 0);
    state.enabled = true;
    await run();
    assert.deepEqual(
      calls.map((c) => c.event),
      ["subscription.reminder"],
    );
    state.consent = true;
    await run();
    await run();
    assert.deepEqual(
      calls.map((c) => c.event),
      ["subscription.reminder", "marketing.newsletter"],
    );
    assert.match(calls[1].paragraphs.at(-1), /unsubscribe/);
  } finally {
    delete globalThis.__engage;
    if (old === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = old;
  }
});
