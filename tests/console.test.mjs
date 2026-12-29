import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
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
      Buffer.from(result.outputFiles[0].text).toString("base64")
  );
}
test("broadcast entitlement rejects expired, invalid, basic, suspended and unknown plans; validates input and escapes email HTML", async () => {
  const {
    canPublishMemberAnnouncements: can,
    announcementInput,
    announcementEmail,
  } = await bundle(`export * from './lib/console/policy'`);
  const org = {
    status: "active",
    subscription_status: "active",
    subscription_plan: "standard_monthly",
    subscription_end_date: "2099-01-01",
  };
  assert.equal(can(org), true);
  for (const patch of [
    { status: "suspended" },
    { subscription_status: "cancelled" },
    { subscription_status: "trial" },
    { subscription_plan: "basic_monthly" },
    { subscription_plan: "unknown" },
    { subscription_end_date: "bad-date" },
    { subscription_end_date: "2000-01-01" },
    { subscription_end_date: null },
  ])
    assert.equal(can({ ...org, ...patch }), false, JSON.stringify(patch));
  assert.equal(can({ ...org, subscription_plan: "premium_annual" }), true);
  assert.equal(can(org, false), false);
  const input = {
    title: "Maintenance",
    message: "Service notice",
    category: "maintenance",
    request_id: crypto.randomUUID(),
  };
  assert.equal(announcementInput.safeParse(input).success, true);
  assert.equal(
    announcementInput.safeParse({
      ...input,
      organization_id: crypto.randomUUID(),
    }).success,
    false,
  );
  assert.equal(
    announcementInput.safeParse({
      ...input,
      expires_at: "2000-01-01T00:00:00.000Z",
    }).success,
    false,
  );
  const template = announcementEmail(
    "<script>",
    "<img src=x onerror=alert(1)>",
    "A&B",
    "support@example.invalid",
  );
  assert.ok(!template.html.includes("<script>"));
  assert.equal(template.html.match(/<img /g)?.length,1);
  assert.match(template.html,/src="https:\/\/coovantaos\.com\.ng\/coovantaos-logo\.png"/);
  assert.doesNotMatch(template.html,/<img[^>]+onerror/i);
  assert.ok(template.html.includes("&lt;img"));
  assert.ok(template.text.startsWith("<img src=x onerror=alert(1)>"));assert.match(template.text,/info@coovantaos.com.ng/);
});
test("announcement API derives tenant and author from session, rejects forged scopes, and never publishes for ineligible plans", async () => {
  const state = {
    actor: null,
    calls: [],
    settings: {
      member_broadcasts_enabled: true,
      email_broadcasts_enabled: true,
      platform_name: "Test",
      support_email: "test@example.invalid",
    },
  };
  globalThis.__consoleApi = state;
  const mocks = {
    "next/server": `export const NextResponse={json:(body,options)=>Response.json(body,options)}`,
    "@/lib/console/server": `export const platformActor=async()=>globalThis.__consoleApi.actor;export const cooperativeActor=platformActor;export const consoleSettings=async()=>globalThis.__consoleApi.settings;export const recordAdminEvent=async()=>{}`,
    "@/lib/supabase/server": `export function createAdminClient(){const q={select:()=>q,eq:()=>q,maybeSingle:async()=>({data:null,error:null})};return {from:()=>q,rpc:async(name,args)=>{globalThis.__consoleApi.calls.push({name,args});return {data:'published-id',error:null}}}}`,
  };
  mocks["./server"] = mocks["@/lib/console/server"];
  const { announcementsApi } = await bundle(
    `export {announcementsApi} from './lib/console/announcements-api'`,
    mocks,
  );
  const input = {
    title: "Members notice",
    message: "Hello members",
    category: "announcement",
    send_email: false,
    expires_at: null,
    request_id: crypto.randomUUID(),
  };
  const req = (body = input) =>
    new Request("http://localhost/api/cooperative/announcements", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  assert.equal((await announcementsApi(req(), "members")).status, 403);
  state.actor = {
    userId: "real-user",
    organizationId: "real-org",
    kind: "cooperative",
    organization: {
      status: "active",
      subscription_plan: "basic_monthly",
      subscription_status: "active",
      subscription_end_date: "2099-01-01",
    },
  };
  assert.equal((await announcementsApi(req(), "members")).status, 403);
  state.actor.organization.subscription_plan = "standard_monthly";
  assert.equal(
    (
      await announcementsApi(
        req({ ...input, organization_id: "other-org" }),
        "members",
      )
    ).status,
    400,
  );
  assert.equal(
    (await announcementsApi(req({ ...input, send_email: true }), "members"))
      .status,
    400,
  );
  assert.equal(state.calls.length, 0);
  assert.equal((await announcementsApi(req(), "members")).status, 201);
  const payload = state.calls[0].args.p_announcement;
  assert.equal(payload.organization_id, "real-org");
  assert.equal(payload.created_by, "real-user");
  assert.equal(payload.scope, "members");
  assert.equal(payload.send_email, false);
  delete globalThis.__consoleApi;
});
test("announcement database publication is atomic, retry-safe and server-only; email leases reuse immutable payloads and stop outside idempotency window", async () => {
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
    const actor = crypto.randomUUID(),
      requestId = crypto.randomUUID();
    const input = {
      scope: "platform",
      organization_id: null,
      title: "Maintenance",
      message: "Example",
      category: "maintenance",
      send_email: true,
      recipient_count: 1,
      request_id: requestId,
      created_by: actor,
      expires_at: null,
    };
    const batches = [
      [{ to: ["test@example.invalid"], subject: "Example", text: "Body" }],
    ];
    const publish = () =>
      db.query(
        "select public.publish_console_announcement($1::jsonb,$2::jsonb) as id",
        [JSON.stringify(input), JSON.stringify(batches)],
      );
    const id = (await publish()).rows[0].id;
    await assert.rejects(publish(), /duplicate key/);
    assert.equal(
      (
        await db.query(
          "select count(*)::int as count from public.announcement_email_batches",
        )
      ).rows[0].count,
      1,
    );
    const claim = () =>
      db.query("select * from public.claim_announcement_email_batch($1)", [id]);
    const first = (await claim()).rows[0];
    assert.equal(first.attempts, 1);
    assert.equal((await claim()).rows.length, 0);
    await db.query(
      "update public.announcement_email_batches set lease_until=now()-interval '1 second' where id=$1",
      [first.id],
    );
    const retry = (await claim()).rows[0];
    assert.equal(retry.id, first.id);
    assert.deepEqual(retry.payload, first.payload);
    assert.deepEqual(retry.first_attempt_at, first.first_attempt_at);
    await db.query(
      "update public.announcement_email_batches set first_attempt_at=now()-interval '24 hours',lease_until=now()-interval '1 second' where id=$1",
      [first.id],
    );
    assert.equal((await claim()).rows.length, 0);
    assert.equal(
      (
        await db.query(
          "select status from public.announcement_email_batches where id=$1",
          [first.id],
        )
      ).rows[0].status,
      "review",
    );
    await db.query(
      "update public.announcement_email_batches set status='pending',first_attempt_at=null where id=$1",
      [first.id],
    );
    await db.query(
      "update public.console_announcements set status='withdrawn' where id=$1",
      [id],
    );
    assert.equal((await claim()).rows.length, 0);
    const bad = {
      ...input,
      request_id: crypto.randomUUID(),
      scope: "members",
      organization_id: null,
    };
    await assert.rejects(
      db.query(
        "select public.publish_console_announcement($1::jsonb,$2::jsonb)",
        [JSON.stringify(bad), JSON.stringify(batches)],
      ),
      /check constraint/,
    );
    assert.equal(
      (
        await db.query(
          "select count(*)::int as count from public.console_announcements",
        )
      ).rows[0].count,
      1,
    );
    const report = (
      await db.query("select public.console_platform_report() as report")
    ).rows[0].report;
    assert.equal(report.cooperatives, 0);
    assert.equal(report.disbursed_principal, 0);
    await db.exec(
      `insert into public.organizations(name,email,cooperative_id,slug,status,subscription_plan,subscription_status) select 'Report test '||g,'report'||g||'@example.invalid','REPORT-'||g,'report-'||g,'active','trial','trial' from generate_series(1,1005) g`,
    );
    assert.equal(
      (await db.query("select public.console_platform_report() as report"))
        .rows[0].report.cooperatives,
      1005,
    );

    for (const role of ["anon", "authenticated"]) {
      await db.exec("set role " + role);
      for (const table of [
        "console_settings",
        "admin_access_events",
        "console_announcements",
        "announcement_email_batches",
      ])
        await assert.rejects(
          db.query("select * from public." + table),
          /permission denied/,
        );
      await assert.rejects(
        db.query("select public.console_platform_report()"),
        /permission denied/,
      );
      await assert.rejects(
        db.query("select * from public.claim_announcement_email_batch($1)", [
          id,
        ]),
        /permission denied/,
      );
      await db.exec("reset role");
    }
  } finally {
    await db.close();
  }
});

test("dashboard notices always narrow member queries to the authenticated cooperative and omit withdrawn/expired messages", async () => {
  const calls = [];
  globalThis.__noticeQuery = calls;
  const client = `export function createAdminClient(){const calls=globalThis.__noticeQuery;const q={select(s){calls.push(['select',s]);return q},eq(k,v){calls.push(['eq',k,v]);return q},or(s){calls.push(['or',s]);return q},order(){return q},limit(){return q},then(resolve){resolve({data:[],error:null})}};return {from:()=>q}};export const createClient=async()=>({})`;
  const { visibleAnnouncements } = await bundle(
    `export {visibleAnnouncements} from './lib/console/server'`,
    { "@/lib/supabase/server": client },
  );
  assert.deepEqual(await visibleAnnouncements("members"), []);
  assert.equal(calls.length, 0);
  await visibleAnnouncements("members", "session-org");
  assert.ok(
    calls.some(
      (c) =>
        c[0] === "eq" && c[1] === "organization_id" && c[2] === "session-org",
    ),
  );
  assert.ok(
    calls.some(
      (c) => c[0] === "eq" && c[1] === "status" && c[2] === "published",
    ),
  );
  assert.ok(
    calls.some((c) => c[0] === "or" && c[1].includes("expires_at.gt.")),
  );
  assert.ok(!calls.find((c) => c[0] === "select")[1].includes("created_by"));
  delete globalThis.__noticeQuery;
});

test("scheduled jobs fail closed when CRON_SECRET is missing, including Bearer undefined", async () => {
  const previous = process.env.CRON_SECRET;
  delete process.env.CRON_SECRET;
  try {
    const mocks = {
      "next/server": `export const NextResponse={json:(body,options)=>Response.json(body,options)}`,
      "@/lib/supabase/server": `export function createAdminClient(){throw Error('Database must not be touched without cron authentication')}`,
      "@/lib/email": `export const sendEmail=async()=>({success:true});export const emailTemplates={}`,
    };
    for (const file of ["process-loan-repayments", "check-expired-trials"]) {
      const { GET } = await bundle(
        `export {GET} from './app/api/cron/${file}/route'`,
        mocks,
      );
      assert.equal(
        (await GET(new Request("http://localhost/api/cron/" + file))).status,
        401,
      );
      assert.equal(
        (
          await GET(
            new Request("http://localhost/api/cron/" + file, {
              headers: { authorization: "Bearer undefined" },
            }),
          )
        ).status,
        401,
      );
    }
  } finally {
    if (previous === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = previous;
  }
});

test("cooperative settings only accept owner notification contacts and reject mixed or protected changes", async () => {
  const state = { writes: [] };
  globalThis.__coopSettings = state;
  state.owner=true;
  const mocks = {
    "next/server": `export const NextResponse={json:(body,options)=>Response.json(body,options)}`,
    "@/lib/console/server": `export const cooperativeActor=async()=>({userId:'actor',organizationId:'own-org',kind:'cooperative',isOwner:globalThis.__coopSettings.owner});export const recordAdminEvent=async()=>{}`,
    "@/lib/supabase/admin": `export function createAdminClient(){const state=globalThis.__coopSettings;const q={update(v){state.writes.push(v);return q},eq(k,v){state.tenant=v;return q},select(){return q},single:async()=>({data:{id:state.tenant},error:null})};return {from:()=>q}}`,
  };
  const { POST } = await bundle(
    `export {POST} from './app/api/cooperative/update-settings/route'`,
    mocks,
  );
  const req = (body) =>
    new Request("http://localhost/api/cooperative/update-settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  assert.equal(
    (await POST(req({ organizationId: "other-org", name: "Hijacked" }))).status,
    403,
  );
  assert.equal(state.writes.length, 0);
  const valid = {organizationId:"own-org",notification_phone:"",notification_email:"owner@example.test",secondary_contact_person:" Jane "};
  state.owner=false;
  assert.equal((await POST(req(valid))).status,403);
  state.owner=true;
  for(const key of ["portal_subdomain","member_id_prefix","approval_workflow","is_admin",
    "name","cooperative_id","status","registered_email","subscription_plan","max_members",
    "loan_disbursement_logic","allowed_loan_types","min_savings_requirement","receiving_account_consent",
    "email_alerts_enabled","sms_alerts_enabled","late_payment_penalty_rate","notification_preferences"]){
    assert.equal((await POST(req({...valid,[key]:0}))).status,403,key);
  }
  assert.equal((await POST(req({...valid,notification_email:"wrong"}))).status,400);
  assert.equal((await POST(req({...valid,notification_phone:"bad"}))).status,400);
  assert.equal(state.writes.length,0);
  const response=await POST(req(valid));
  assert.equal(response.status,200);
  assert.deepEqual(await response.json(),{success:true});
  assert.equal(state.tenant,"own-org");
  assert.equal(state.writes[0].notification_phone,null);
  assert.equal(state.writes[0].secondary_contact_person,"Jane");
  assert.equal(state.writes[0].subscription_plan,undefined);
  delete globalThis.__coopSettings;
});
