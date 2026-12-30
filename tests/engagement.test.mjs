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
    termEnd: new Date(Date.now() + 86400000).toISOString(),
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
        "@/lib/pricing-server":
          "export const currentPricing=async()=>({prices:{basic_monthly:34500}})",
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
        "@/lib/supabase/server": `export function createAdminClient(){return {rpc:async()=>({data:globalThis.__engage.consent?[{organization_id:'org',user_id:'user',email:'optin@example.invalid',token:'token',event_key:'campaign:issue:1'}]:[]}),from(table){
 const s=globalThis.__engage
 const org={id:'org',user_id:'user',email:'optin@example.invalid',name:'Example',status:'active',subscription_status:'active',subscription_plan:'basic_monthly',subscription_end_date:s.termEnd}
 const q={update:()=>q,delete:()=>q,select:()=>q,order:()=>q,in:()=>q,eq:()=>q,lte:()=>q,gte:()=>q,gt:()=>q,is:()=>q,range:()=>q,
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
test("website confirmation, scoped consent, deduplication, unsubscribe and campaign deletion preserve history", async () => {
  const db = new PGlite();
  try {
    for (const f of [
      "tests/fixtures/schema.sql",
      ...[
        "20261018120121_professional_admin_communications",
        "20261019163155_verified_subscription_checkout",
        "20261024142011_notification_email_delivery",
        "20261215120000_workspace_engagement",
        "20261215223000_website_newsletter",
        "20261218112000_contact_channels",
      ].map((n) => "supabase/migrations/" + n + ".sql"),
    ])
      await db.exec(readFileSync(f, "utf8"));
    const rows = async (sql) => (await db.query(sql)).rows;
    const queue = () =>
      rows(
        "select * from newsletter_queue((select id from engagement_campaigns limit 1),40)",
      );
    await db.exec(`insert into newsletter_requests(token_hash,email,subscribe,message) values(repeat('a',64),'reader@example.invalid',true,null),(repeat('b',64),'visitor@example.invalid',false,'How do I register?');
 insert into newsletter_requests values(repeat('c',64),'expired@example.invalid',true,null,now()-interval '1 day');
 select confirm_newsletter_request(repeat('b',64));select confirm_newsletter_request(repeat('c',64));`);
    assert.deepEqual(await rows("select channel from website_enquiries"), [
      { channel: "enquiry" },
    ]);
    await assert.rejects(
      db.exec("update website_enquiries set channel='arbitrary'"),
    );
    assert.equal(
      (await rows("select * from newsletter_subscribers")).length,
      0,
    );
    await db.exec("select confirm_newsletter_request(repeat('a',64))");
    assert.equal(
      (
        await rows(
          "select confirm_newsletter_request(repeat('a',64)) as result",
        )
      )[0].result,
      null,
    );
    await db.exec(`insert into engagement_campaigns(kind,title,body,audience,starts_at,ends_at,active,launched)
 values('newsletter','My issue','Message','public',now(),now()+interval '1 day',true,true);`);
    const [visitor] = await queue();
    assert.equal(visitor.email, "reader@example.invalid");
    assert.equal(visitor.organization_id, null);
    await db.exec(`insert into organizations(cooperative_id,name,slug,email,status,subscription_plan,subscription_status) values('COOP0000001','Fixture','fixture','admin@example.invalid','active','basic_monthly','active');
 insert into auth.users(id,email) values(gen_random_uuid(),'reader@example.invalid');
 insert into organization_admins(organization_id,user_id,email,full_name) select o.id,u.id,u.email,'Test Admin' from organizations o,auth.users u;
 insert into engagement_preferences(organization_id,user_id,email,subscribed) select organization_id,user_id,email,true from organization_admins;
 insert into newsletter_subscribers(email) values('guest@example.invalid');
 update engagement_campaigns set audience='all',starts_at=now();`);
    assert.equal((await queue()).length, 1);
    await db.exec(
      `update engagement_campaigns set config='{"includeWebsite":true}';insert into newsletter_subscribers(email,confirmed_at) values('late@example.invalid',now()+interval '5 minutes')`,
    );
    const both = await queue();
    assert.equal(both.length, 2);
    assert.ok(both.find((r) => r.email === visitor.email).organization_id);
    await db.query("select unsubscribe_marketing($1)", [visitor.token]);
    assert.deepEqual(
      (await queue()).map((x) => x.email),
      ["guest@example.invalid"],
    );
    await db.exec("update engagement_campaigns set active=false");
    assert.equal((await queue()).length, 0);
    await db.exec(`update engagement_campaigns set active=true;
 insert into notification_email_deliveries(event_key,event,recipient,status,campaign_id) select q.event_key,'marketing.newsletter',q.email,'sent',c.id from engagement_campaigns c cross join lateral newsletter_queue(c.id,40) q`);
    assert.equal((await queue()).length, 0);
    await db.exec("delete from engagement_campaigns");
    assert.deepEqual(
      await rows(
        "select campaign_id,status from notification_email_deliveries",
      ),
      [{ campaign_id: null, status: "sent" }],
    );
    await db.exec("set role anon");
    for (const sql of [
      "select * from newsletter_subscribers",
      "select * from newsletter_requests",
      "select * from website_enquiries",
      "select * from newsletter_queue(null,40)",
      "select confirm_newsletter_request('x')",
      "select unsubscribe_marketing(null)",
    ])
      await assert.rejects(rows(sql), /permission denied/);
  } finally {
    await db.close();
  }
});
test("email footers share the public contact details in HTML and plain text", async () => {
  const { brandedMail, withContact, address, phone, phoneHref } = await bundle(
    'export * from "./lib/email-brand"; export { address, phone, phoneHref } from "./lib/platform-contact"',
  );
  const html = brandedMail("Payment receipt", "<p>Payment confirmed.</p>");
  const text = withContact("Payment confirmed.");
  for (const field of [phone, address]) {
    assert.ok(html.includes(field));
    assert.ok(text.includes(field));
  }
  assert.equal(withContact(text), text);
  assert.equal(phoneHref, "tel:" + phone.replace(/\s/g, ""));
  assert.ok(html.includes(`href="${phoneHref}"`));
});

test("newsletter images require a hosted file and escaped alt text and retain the brand and preference link", async () => {
  const { newsletterMail, campaignInput } = await bundle(
    'export * from "./lib/newsletter-mail";export * from "./lib/engagement";',
  );
  const issue = {
    kind: "newsletter",
    audience: "public",
    title: "December <news>",
    body: "New <script>issue",
    starts_at: new Date().toISOString(),
    ends_at: new Date(Date.now() + 86400000).toISOString(),
    config: {
      image: "00000000-0000-0000-0000-000000000000.jpg",
      alt: 'Photo " onclick="test',
    },
  };
  for (const image of [
    "javascript:alert(1)",
    "https://example.invalid/p.png",
    "../logo.jpg",
  ])
    assert.throws(() =>
      campaignInput({ ...issue, config: { image, alt: "Example" } }),
    );
  assert.throws(() =>
    campaignInput({ ...issue, config: { image: issue.config.image } }),
  );
  const { html } = newsletterMail(
    campaignInput(issue),
    "https://coovantaos.com.ng/unsubscribe?token=test",
  );
  assert.doesNotMatch(html, /<script>|" onclick="/);
  for (const text of [
    "#0055E7",
    "coovantaos-logo.png",
    "info@coovantaos.com.ng",
    "+234 912 664 2933",
    'href="tel:+2349126642933"',
    "Suite 211, Ammsco Plaza, Opposite Murtala Muhammad Square, Kaduna State.",
    issue.config.image,
    "Unsubscribe",
  ])
    assert.ok(html.includes(text), text);
});
test("marketing routes require a platform session and allow deleting a launched issue only for email campaigns", async () => {
  const s = (globalThis.__marketing = { actor: null, queries: [] });
  try {
    const { POST } = await bundle(
      'export {POST} from "./app/api/super_admin/marketing/route"',
      {
        "@/lib/supabase/server": `export function createAdminClient(){return{from:()=>{const q={delete(){return q},or(f){globalThis.__marketing.queries.push(f);return q},eq(){return q},select(){return q},single(){return {data:{id:"issue"}}}};return q}}}`,
        "@/lib/console/server":
          "export const recordAdminEvent=async()=>true,platformActor=async()=>globalThis.__marketing.actor,consoleSettings=async()=>({})",
        "@/lib/email": "export const sendEmail=()=>{throw Error()}",
        "@/lib/newsletter-delivery":
          "export const deliverIssue=()=>{throw Error()}",
        "@/lib/auth-actions": "export const allowAuthRequest=async()=>true",
      },
    );
    const run = () =>
      POST(
        new Request("https://example.invalid", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ action: "delete", id: "issue" }),
        }),
      );
    assert.equal((await run()).status, 403);
    assert.deepEqual(s.queries, []);
    s.actor = { userId: "admin" };
    assert.equal((await run()).status, 200);
    assert.deepEqual(s.queries, [
      "launched.eq.false,kind.in.(newsletter,update)",
    ]);
  } finally {
    delete globalThis.__marketing;
  }
});
test("email clients can post one-click unsubscribe and GET never changes preferences", async () => {
  const token = "00000000-0000-4000-8000-000000000000";
  const route = await bundle('export * from "./app/api/unsubscribe/route"', {
    "@/lib/supabase/server":
      'export const createAdminClient=()=>({rpc:(name,args)=>({data:name==="unsubscribe_marketing"&&args.p_token==="00000000-0000-4000-8000-000000000000"})})',
  });
  assert.equal(route.GET, undefined);
  const request = (body) =>
    new Request("https://example.invalid/api/unsubscribe?token=" + token, {
      method: "POST",
      body,
    });
  assert.equal((await route.POST(request(""))).status, 400);
  assert.equal(
    (await route.POST(request("List-Unsubscribe=One-Click"))).status,
    200,
  );
});

test("direct contact sends to the team, preserves replies and only acknowledges accepted messages", async () => {
  const s = (globalThis.__direct = { sent: [], saved: [], accept: false });
  try {
    const { submit, send, confirm } = await bundle(
      'export {POST as submit} from "./app/api/contact/route";export {POST as send} from "./app/api/super_admin/marketing/contacts/route";export {POST as confirm} from "./app/api/newsletter/route"',
      {
        "@/lib/auth-actions":
          'import {createHash} from "node:crypto";export const tokenHash=v=>createHash("sha256").update(v).digest("hex"),allowAuthRequest=async()=>!globalThis.__direct.blocked',
        "@/lib/turnstile":
          "export const guardTurnstile=async(r,t,a)=>t===a?null:new Response(null,{status:400})",
        "@/lib/console/server":
          "export const recordAdminEvent=async()=>true,platformActor=async()=>globalThis.__direct.actor,consoleSettings=async()=>({email_broadcasts_enabled:!globalThis.__direct.paused})",
        "@/lib/auth-input":
          'export const siteUrl=()=>"https://example.invalid"',
        "@/lib/email":
          "export const sendEmail=async m=>{const s=globalThis.__direct;s.sent.push(m);return {success:s.accept}}",
        "@/lib/supabase/server": `export function createAdminClient(){
     const s=globalThis.__direct;
     return {rpc:async()=>({data:s.confirmed}),from(table){
       const q={upsert(v){s.saved.push({table,...v});return {}},select(){return q},eq(k,v){q[k]=v;return q},is(k,v){q[k]=v;return q},
       maybeSingle(){
        if(table==='newsletter_requests')return {data:{email:"home@example.invalid",message:"Enquiry"}};
        if(table==='website_enquiries')return {data:s.saved.find(item=>item.id===q.id)};
        return {data:q.unsubscribed_at===null&&s.active===q.email?{email:q.email,token:"token"}:null}
       }};
       return q;
     }};
    }`,
      },
    );
    const post = (fn, body) =>
      fn(
        new Request("https://example.invalid", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        }),
      );
    const requestId = "00000000-0000-4000-8000-000000000001";
    const data = {
      requestId,
      firstName: "Ada",
      lastName: "User",
      email: "Visitor@example.invalid",
      subject: "New enquiry",
      phone: "1234",
      cooperative: "City",
      message: "<script>test</script>",
      turnstileToken: "contact",
      to: "bad@example.invalid",
    };
    for (const bad of [
      { subject: "a\nbcc:x" },
      { channel: "bad@example.invalid" },
      { email: "bad" },
      { turnstileToken: "" },
      { message: " " },
      { message: "a".repeat(1001) },
    ])
      assert.equal((await post(submit, { ...data, ...bad })).status, 400);
    s.blocked = true;
    assert.equal((await post(submit, data)).status, 429);
    assert.equal(s.sent.length, 0);
    s.blocked = false;
    assert.equal((await post(submit, data)).status, 503);
    assert.equal(s.sent.length, 1);
    assert.equal(s.saved.length, 0);
    s.accept = true;
    assert.equal((await post(submit, data)).status, 200);
    const [first, staff, receipt] = s.sent;
    assert.equal(first.idempotencyKey, staff.idempotencyKey);
    assert.equal(staff.to, "enquiry@coovantaos.com.ng");
    assert.equal(receipt.channel, "enquiry");
    assert.equal(staff.replyTo, "visitor@example.invalid");
    assert.match(staff.html, /&lt;script&gt;/);
    assert.match(staff.text, /City/);
    assert.equal(receipt.to, staff.replyTo);
    assert.doesNotMatch(receipt.html, /script|New enquiry/);
    assert.equal(s.saved[0].table, "website_enquiries");
    const draft = {
      action: "email",
      requestId,
      title: "Hello",
      body: "New offer",
      recipient: { kind: "subscriber", email: "reader@example.invalid" },
    };
    assert.equal((await post(send, draft)).status, 403);
    s.actor = { userId: "admin" };
    assert.equal((await post(send, draft)).status, 409);
    s.active = draft.recipient.email;
    s.paused = true;
    assert.equal((await post(send, draft)).status, 409);
    assert.equal(s.sent.length, 3);
    s.paused = false;
    assert.equal((await post(send, draft)).status, 200);
    const mail = s.sent.at(-1);
    assert.equal(mail.to, s.active);
    assert.match(mail.html, /Unsubscribe/);
    assert.match(mail.text, /unsubscribe\?token=token/);
    assert.match(mail.unsubscribeUrl, /api\/unsubscribe\?token=token/);
    s.active = null;
    assert.equal((await post(send, draft)).status, 409);
    assert.equal(s.sent.length, 4);
    assert.equal(
      (
        await post(send, {
          ...draft,
          recipient: {
            kind: "enquiry",
            id: s.saved[0].id,
            email: "bad@example.invalid",
          },
        })
      ).status,
      200,
    );
    assert.equal(s.sent.at(-1).to, staff.replyTo);
    const input = { action: "confirm", token: "a".repeat(64) };
    assert.equal((await post(confirm, input)).status, 400);
    assert.equal(s.sent.length, 5);
    s.confirmed = { enquiry: true };
    assert.equal((await post(confirm, input)).status, 200);
    assert.equal(s.sent.at(-1).replyTo, "home@example.invalid");
    assert.equal(s.sent.at(-1).to, staff.to);
    for (const channel of ["support", "info", "enquiry"]) {
      assert.equal(
        (await post(submit, { ...data, channel, subject: channel })).status,
        200,
      );
      assert.equal(s.sent.at(-2).to, channel + "@coovantaos.com.ng");
      assert.equal(s.sent.at(-1).channel, channel);
      const saved = s.saved.at(-1);
      assert.equal(saved.channel, channel);
      assert.equal(
        (
          await post(send, {
            ...draft,
            channel: "invalid",
            recipient: { kind: "enquiry", id: saved.id },
          })
        ).status,
        200,
      );
      assert.equal(s.sent.at(-1).channel, channel);
      assert.equal(s.sent.at(-1).to, staff.replyTo);
    }
  } finally {
    delete globalThis.__direct;
  }
});

test("published prices are atomic, restricted, revisioned and compatible with active discounts", async () => {
  const db = new PGlite();
  try {
    for (const file of [
      "tests/fixtures/schema.sql",
      ...[
        "20261018120121_professional_admin_communications",
        "20261019163155_verified_subscription_checkout",
        "20261024142011_notification_email_delivery",
        "20261215120000_workspace_engagement",
        "20261216154500_package_pricing",
      ].map((n) => "supabase/migrations/" + n + ".sql"),
    ])
      await db.exec(readFileSync(file, "utf8"));
    await db.exec(`insert into auth.users(id,email) values(gen_random_uuid(),'owner@example.invalid');
   insert into super_admins(user_id,full_name,email,role) select id,'Owner',email,'super_admin' from auth.users;
   insert into engagement_campaigns(kind,title,body,audience,starts_at,ends_at,config,active) values('discount','Initial','','all',now(),now()+interval '2 days','{"unit":"naira","value":5000,"plan":"basic_monthly","purpose":"all"}',true)`);
    const base = (await db.query("select prices from subscription_pricing"))
      .rows[0].prices;
    const { validPrices, priceKobo } = await bundle(
      'export * from "./lib/plan-prices"',
    );
    assert.ok(validPrices(base));
    assert.equal(priceKobo(base, "trial"), 0);
    const publish = (revision, prices) =>
      db.query(
        "insert into subscription_pricing(revision,prices,published_by) select $1,$2,user_id from super_admins",
        [revision, prices],
      );
    for (const invalid of [
      { trial: 5 },
      { basic_monthly: 0 },
      { basic_monthly: 1.2 },
      { basic_monthly: "35000" },
      { basic_monthly: 1000000000 },
    ]) {
      const edited = { ...base, ...invalid };
      assert.equal(validPrices(edited), false);
      await assert.rejects(publish(2, edited), /invalid_prices/);
    }
    await assert.rejects(
      publish(2, { ...base, basic_monthly: 4800 }),
      /discount_conflict/,
    );
    await publish(2, { ...base, basic_monthly: 35500 });
    await assert.rejects(
      publish(2, { ...base, basic_monthly: 53000 }),
      /stale_revision/,
    );
    assert.equal(
      (
        await db.query(
          "select (prices->>'basic_monthly')::int amount from subscription_pricing order by revision desc limit 1",
        )
      ).rows[0].amount,
      35500,
    );
    await assert.rejects(
      db.exec(
        `update engagement_campaigns set config=config || '{"value":35500}'`,
      ),
      /discount_conflict/,
    );
    await db.exec("update engagement_campaigns set active=false");
    await publish(3, { ...base, basic_monthly: 4800 });
    await assert.rejects(
      db.exec("update engagement_campaigns set active=true"),
      /discount_conflict/,
    );
    await db.exec("update super_admins set status='inactive'");
    await assert.rejects(publish(4, base), /invalid_publisher/);
    for (const role of ["authenticated", "anon"]) {
      await db.exec("set role " + role);
      await assert.rejects(
        db.exec("select * from subscription_pricing"),
        /permission denied/,
      );
      await assert.rejects(
        db.exec("delete from subscription_pricing"),
        /permission denied/,
      );
      await db.exec("reset role");
    }
  } finally {
    await db.close();
  }
});
test("only platform owners can publish and new prices flow to the public catalogue, discounts and quotes", async () => {
  const s = (globalThis.__catalog = {
    actor: null,
    role: "manager",
    events: [],
    prices: {
      basic_monthly: 30000,
      basic_annual: 360000,
      standard_monthly: 70000,
      standard_annual: 840000,
      premium_monthly: 100000,
      premium_annual: 1200000,
    },
    revision: 1,
  });
  try {
    const { POST, GET, plans, offers, offerPrice } = await bundle(
      `export * from "./app/api/super_admin/packages/route"; export { GET as plans } from "./app/api/subscription/plans/route";export {GET as offers} from "./app/api/offers/route";export {offerPrice} from "./lib/offer-price"`,
      {
        "next/server": "export const NextResponse=Response",
        "@/lib/auth-actions": "export const allowAuthRequest=async()=>true",
        "@/lib/console/server": `export const platformActor=async()=>globalThis.__catalog.actor,cooperativeActor=()=>null,recordAdminEvent=async(r,a,k,o,d)=>globalThis.__catalog.events.push(d)`,
        "@/lib/supabase/server": `export function createAdminClient(){
     const s=globalThis.__catalog;
     return {rpc:async(name,args)=>({data:args.p_plan==='basic_monthly'?[{amount_kobo:args.p_amount*0.9,discount_id:'promo'}]:[]}),
     from(table){
       const q={select(){return q},eq(k,v){q[k]=v;return q},lte(){return q},gt(){return q},order(){return q},limit(){return q},
         insert(row){q.pending=row;return q},
         maybeSingle:async()=>({data:q.role===s.role?{id:'owner'}:null}),
         single:async()=>{if(q.pending)Object.assign(s,q.pending);return {data:{prices:s.prices,revision:s.revision}}},
         then:resolve=>resolve({data:table==='engagement_campaigns'?[{kind:'discount',config:{}}]:[{prices:s.prices,revision:s.revision}]})};
       return q;
    }}
    }`,
      },
    );
    const next = { ...s.prices, basic_monthly: 41000 };
    const request = (prices = next) =>
      POST(
        new Request("https://example.invalid", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ revision: 1, prices, published_by: "fake" }),
        }),
      );
    assert.equal((await request()).status, 403);
    s.actor = { userId: "admin" };
    assert.equal((await GET()).status, 403);
    assert.equal((await request()).status, 403);
    s.role = "super_admin";
    assert.equal((await GET()).status, 200);
    assert.equal((await request({ ...next, trial: 1 })).status, 400);
    assert.equal((await request()).status, 200);
    assert.equal((await request()).status, 409);
    assert.equal(s.published_by, "admin");
    assert.equal(s.events.length, 1);
    const catalog = await (await plans()).json();
    assert.equal(catalog.plansByTier.basic[0].priceNaira, 41000);
    assert.equal(catalog.plansByTier.basic[1].savings, 132000);
    assert.equal(catalog.plansByTier.trial[0].priceKobo, 0);
    const response = await (
      await offers(new Request("https://example.invalid/api/offers"))
    ).json();
    assert.equal(response.base.basic_monthly, 4100000);
    assert.equal(response.prices.basic_monthly, 3690000);
    assert.equal(
      (await offerPrice("basic_monthly", "subscription")).amount_kobo,
      3690000,
    );
    s.prices = null;
    await assert.rejects(
      offerPrice("basic_monthly", "registration"),
      /unavailable/,
    );
  } finally {
    delete globalThis.__catalog;
  }
});

test("Resend sender and reply address follow the channel, leaving platform notifications intact", async () => {
  const old = process.env.RESEND_API_KEY;
  process.env.RESEND_API_KEY = "test-only";
  try {
    const { sendEmail } = await bundle(
      'export {sendEmail} from "./lib/email"',
      {
        resend:
          'export class Resend {emails={send:async mail=>{globalThis.__channelMail=mail;return {data:{id:"accepted"}}}}}',
        react: "export function createElement(){}",
      },
    );
    for (const [channel, name] of [
      ["support", "CoovantaOS Support"],
      ["enquiry", "CoovantaOS Enquiries"],
      ["info", "CoovantaOS"],
      [undefined, "CoovantaOS"],
    ]) {
      const sent = await sendEmail({
        channel,
        to: "customer@example.invalid",
        subject: "Test",
        text: "Hello",
        html: "<p>Hello</p>",
      });
      assert.ok(sent.success);
      const mail = globalThis.__channelMail;
      assert.equal(
        mail.from,
        name + " <" + (channel || "notifications") + "@coovantaos.com.ng>",
      );
      assert.equal(mail.replyTo, (channel || "info") + "@coovantaos.com.ng");
      for (const key of ["support", "enquiry", "info"]) {
        assert.ok(mail.html.includes(key + "@coovantaos.com.ng"));
        assert.ok(mail.text.includes(key + "@coovantaos.com.ng"));
      }
    }
  } finally {
    if (old === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = old;
    delete globalThis.__channelMail;
  }
});
