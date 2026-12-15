import { test } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync, writeFileSync, unlinkSync } from "node:fs";
import { build } from "esbuild";
import { pathToFileURL } from "node:url";
const root = new URL("../", import.meta.url).pathname;
async function bundle(entry, mocks = {}) {
  const r = await build({
    stdin: { contents: entry, resolveDir: root, loader: "ts" },
    bundle: true,
    write: false,
    platform: "node",
    format: "esm",
    banner: {
      js: 'import {createRequire} from "node:module";const require=createRequire(import.meta.url);',
    },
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
  const f = root + "node_modules/.upgrade-test-" + crypto.randomUUID() + ".mjs";
  writeFileSync(f, r.outputFiles[0].text);
  try {
    return await import(pathToFileURL(f).href);
  } finally {
    unlinkSync(f);
  }
}
test("verified testing upgrades activate immediately and old verified-but-unapplied invoices recover once; registration still requires an authorized background decision", async () => {
  const db = new PGlite();
  try {
    await db.exec(readFileSync(root + "tests/fixtures/schema.sql", "utf8"));
    await db.exec(readFileSync(root + "tests/fixtures/triggers.sql", "utf8"));
    for (const f of readdirSync(root + "supabase/migrations").sort())
      if (!f.endsWith("_verified_subscription_activation.sql"))
        await db.exec(readFileSync(root + "supabase/migrations/" + f, "utf8"));
    const org = crypto.randomUUID(),
      owner = crypto.randomUUID(),
      platform = crypto.randomUUID();
    for (const id of [owner, platform])
      await db.query("insert into auth.users(id,email)values($1,$2)", [
        id,
        id + "@example.invalid",
      ]);
    await db.query(
      "insert into super_admins(user_id,email,full_name,role,status)values($1,'platform@example.invalid','Platform','super_admin','active')",
      [platform],
    );
    await db.query(
      "insert into organizations(id,name,email,slug,cooperative_id,status,subscription_plan,subscription_status,subscription_start_date,subscription_end_date)values($1::uuid,'Billing','billing@example.invalid',$1::uuid::text,$1::uuid::text,'active','basic_monthly','active',now()-interval '1 day',now()+interval '29 days')",
      [org],
    );
    async function invoice(
      target = "standard_monthly",
      mode = "test",
      purpose = "subscription",
      orgId = org,
    ) {
      const id = crypto.randomUUID(),
        o = (await db.query("select * from organizations where id=$1", [orgId]))
          .rows[0];
      await db.query(
        "insert into cooperative_subscription_invoices(id,organization_id,created_by,reference,target_plan,old_plan,old_status,old_end_date,amount_kobo,duration_days,max_members,max_admins,change_type,mode,purpose)values($1,$2,$3,$4,$5,$6,$7,$8,7000000,30,500,5,$9,$10,$11)",
        [
          id,
          orgId,
          owner,
          "TCPLAN-" + id,
          target,
          o.subscription_plan,
          o.subscription_status,
          o.subscription_end_date,
          target === "basic_monthly" ? "downgrade" : "upgrade",
          mode,
          purpose,
        ],
      );
      return { id, reference: "TCPLAN-" + id, mode };
    }
    const first = await invoice();
    const settle = (i, mode = i.mode, provider = "provider-" + i.id) =>
      db.query(
        "select settle_cooperative_subscription($1,$2,7000000,'NGN',$3) result",
        [i.reference, provider, mode],
      );
    await settle(first);
    assert.equal(
      (
        await db.query(
          "select subscription_plan from organizations where id=$1",
          [org],
        )
      ).rows[0].subscription_plan,
      "basic_monthly",
    );
    const paid = (
      await db.query(
        "select paid_at from cooperative_subscription_invoices where id=$1",
        [first.id],
      )
    ).rows[0].paid_at;
    await db.exec(
      readFileSync(
        root +
          "supabase/migrations/20261025163110_verified_subscription_activation.sql",
        "utf8",
      ),
    );
    const activated = (await settle(first)).rows[0].result;
    assert.equal(activated.applied, true);
    assert.equal(activated.test, true);
    assert.equal(activated.plan, "standard_monthly");
    assert.equal(
      (
        await db.query(
          "select subscription_plan from organizations where id=$1",
          [org],
        )
      ).rows[0].subscription_plan,
      "standard_monthly",
    );
    const row = (
      await db.query(
        "select * from cooperative_subscription_invoices where id=$1",
        [first.id],
      )
    ).rows[0];
    assert.equal(row.mode, "test");
    assert.equal(row.status, "completed");
    assert.equal(new Date(row.paid_at).getTime(), new Date(paid).getTime());
    const end = row.effective_end;
    assert.equal((await settle(first)).rows[0].result.replayed, true);
    assert.equal(
      new Date(
        (
          await db.query(
            "select subscription_end_date from organizations where id=$1",
            [org],
          )
        ).rows[0].subscription_end_date,
      ).getTime(),
      new Date(end).getTime(),
    );
    assert.equal(
      (
        await db.query(
          "select count(*)::int n from subscription_change_history",
        )
      ).rows[0].n,
      1,
    );
    await assert.rejects(() => settle(first, "live"), /does not match/);
    await assert.rejects(
      () => settle(first, "test", "wrong-provider"),
      /identity mismatch/,
    );
    const premium = await invoice("premium_monthly");
    assert.equal(
      (await settle(premium)).rows[0].result.plan,
      "premium_monthly",
    );
    const lower = await invoice("basic_monthly");
    assert.equal((await settle(lower)).rows[0].result.scheduled, true);
    assert.equal(
      (
        await db.query(
          "select subscription_plan from organizations where id=$1",
          [org],
        )
      ).rows[0].subscription_plan,
      "premium_monthly",
    );
    const applicant = crypto.randomUUID();
    await db.query(
      "insert into organizations(id,name,email,slug,cooperative_id,status,subscription_plan,subscription_status)values($1::uuid,'Applicant','applicant@example.invalid',$1::uuid::text,$1::uuid::text,'pending','standard_monthly','pending_payment')",
      [applicant],
    );
    const registration = await invoice(
      "standard_monthly",
      "test",
      "registration",
      applicant,
    );
    await settle(registration);
    assert.equal(
      (
        await db.query("select status from organizations where id=$1", [
          applicant,
        ])
      ).rows[0].status,
      "pending",
    );
    await assert.rejects(
      () =>
        db.query(
          "select review_cooperative_registration($1,$2,true,'Verified background and registration','{}','live')",
          [applicant, platform],
        ),
      /successful live/,
    );
    await assert.rejects(
      () =>
        db.query(
          "select review_cooperative_registration($1,$2,true,'Verified background and registration','{}','test')",
          [applicant, owner],
        ),
      /platform administrator/,
    );
    const approved = (
      await db.query(
        "select review_cooperative_registration($1,$2,true,'Verified background and registration','{}','test') result",
        [applicant, platform],
      )
    ).rows[0].result;
    assert.equal(approved.organization.status, "active");
    assert.equal(approved.organization.subscription_status, "active");
    await assert.rejects(
      () =>
        db.query(
          "select review_cooperative_registration($1,$2,true,'Verified background and registration','{}','test')",
          [applicant, platform],
        ),
      /already been reviewed/,
    );
    assert.equal(
      (
        await db.query(
          "select has_function_privilege('authenticated','review_cooperative_registration(uuid,uuid,boolean,text,jsonb,text)','EXECUTE') allowed",
        )
      ).rows[0].allowed,
      false,
    );
  } finally {
    await db.close();
  }
});
test("registration welcome and approval mail use the saved primary administrator, escaped templates and distinct persistent delivery keys", async () => {
  const state = (globalThis.__registrationMail = {
    sent: [],
    owners: [
      { email: "secondary@example.invalid", is_primary: false },
      { email: "primary@example.invalid", is_primary: true },
    ],
  });
  const { sendRegistrationOpened, sendRegistrationDecision } = await bundle(
    `export * from './lib/cooperative-registration-notifications'`,
    {
      "@/lib/notification-email": `export async function sendTrackedNotification(input){globalThis.__registrationMail.sent.push(input);return true}`,
      "@/lib/auth-input": `export const siteUrl=()=>"https://trustcoop.example"`,
      "@/lib/supabase/server": `export function createAdminClient(){return {from(){const q={select(){return q},eq(){return q},order(){return q},async limit(){return {data:globalThis.__registrationMail.owners,error:null}}};return q}}}`,
    },
  );
  const org = {
    id: crypto.randomUUID(),
    name: "<Coop & partners>",
    cooperative_id: "COOPTEST",
    approved_at: new Date().toISOString(),
  };
  assert.equal(
    await sendRegistrationOpened(org, "verified@example.invalid", true),
    true,
  );
  assert.equal(
    await sendRegistrationDecision(
      org,
      true,
      "Background verification complete",
    ),
    true,
  );
  assert.equal(state.sent[0].email, "verified@example.invalid");
  assert.equal(state.sent[1].email, "primary@example.invalid");
  assert.match(state.sent[0].key, /registration.opened:/);
  assert.match(state.sent[1].key, /registration.approved:/);
  assert.match(state.sent[1].html, /Sign in to CoovantaOS/);
  assert.match(state.sent[0].html, /&lt;Coop &amp; partners&gt;/);
  assert.doesNotMatch(state.sent[1].html, /<Coop|password.*:/);
  state.owners = [{ email: "legacy@example.invalid", is_primary: false }];
  assert.equal(
    await sendRegistrationDecision(
      org,
      true,
      "Background verification complete",
    ),
    true,
  );
  assert.equal(state.sent.at(-1).email, "legacy@example.invalid");
  state.owners = [
    { email: "one@example.invalid", is_primary: false },
    { email: "two@example.invalid", is_primary: false },
  ];
  const count = state.sent.length;
  assert.equal(
    await sendRegistrationDecision(
      org,
      true,
      "Background verification complete",
    ),
    false,
  );
  assert.equal(state.sent.length, count);
});
test("email delivery returns actual provider acceptance, acknowledges a recorded duplicate and allows an explicit fresh resend after a failed attempt", async () => {
  const state = (globalThis.__criticalMail = {
    rows: new Map(),
    sent: [],
    fail: false,
  });
  const { sendTrackedNotification } = await bundle(
    `export {sendTrackedNotification} from './lib/notification-email'`,
    {
      "@/lib/email": `export async function sendEmail(input){globalThis.__criticalMail.sent.push(input);return globalThis.__criticalMail.fail?{success:false}:{success:true,messageId:'accepted-provider-id'}}`,
      "@/lib/supabase/server": `export function createAdminClient(){return {from(){let inserted,updated,filters=[];const q={select(){return q},eq(k,v){filters.push([k,v]);return q},insert(row){inserted=row;return q},update(row){updated=row;return q},async maybeSingle(){const rows=globalThis.__criticalMail.rows;if(inserted){if(rows.has(inserted.event_key))return {error:{code:'23505'}};rows.set(inserted.event_key,{...inserted});return {data:{event_key:inserted.event_key}}}return {data:[...rows.values()].find(r=>filters.every(([k,v])=>r[k]===v))||null}},then(resolve){for(const row of globalThis.__criticalMail.rows.values())if(filters.every(([k,v])=>row[k]===v))Object.assign(row,updated);resolve({error:null})}};return q}}}`,
    },
  );
  const input = {
    key: "registration.opened:org",
    event: "registration.opened",
    org: "org",
    email: "owner@example.invalid",
    title: "Welcome",
    paragraphs: ["Account saved"],
    html: "<h1>Branded account template</h1>",
  };
  assert.equal(await sendTrackedNotification(input), true);
  assert.equal(await sendTrackedNotification(input), true);
  assert.equal(state.sent.length, 1);
  assert.equal(
    state.rows.get(input.key).provider_message_id,
    "accepted-provider-id",
  );
  assert.equal(state.sent[0].html, input.html);
  state.fail = true;
  const failed = { ...input, key: input.key + ":retry" };
  assert.equal(await sendTrackedNotification(failed), false);
  assert.equal(state.rows.get(failed.key).status, "failed");
  assert.equal(await sendTrackedNotification(failed), false);
  assert.equal(state.sent.length, 2);
  state.fail = false;
  assert.equal(
    await sendTrackedNotification({
      ...failed,
      key: failed.key + ":explicit-resend",
    }),
    true,
  );
  assert.equal(state.sent.length, 3);
});
test("platform email resend is rate limited, reads the saved account status and ignores any supplied recipient or approval flag", async () => {
  const state = (globalThis.__resendRegistration = {
    actor: null,
    limited: false,
    sent: [],
    org: {
      subscription_plan: "trial",
      id: crypto.randomUUID(),
      name: "Coop",
      cooperative_id: "COOPTEST",
      status: "active",
    },
    ok: true,
  });
  const { POST } = await bundle(
    `export {POST} from './app/api/super_admin/approvals/email/route'`,
    {
      "next/server": `export const NextResponse={json:(b,o)=>Response.json(b,o)}`,
      "@/lib/console/server": `export async function platformActor(){return globalThis.__resendRegistration.actor}export async function recordAdminEvent(){return true}`,
      "@/lib/auth-actions": `export async function allowAuthRequest(){return !globalThis.__resendRegistration.limited}`,
      "@/lib/cooperative-registration-notifications": `export async function sendConfirmedRegistration(){return null}export async function primaryRegistrationEmail(){return 'saved@example.invalid'}export async function sendRegistrationOpened(org,email,trial,attempt){globalThis.__resendRegistration.sent.push({org,email,trial,attempt});return globalThis.__resendRegistration.ok}export async function sendRegistrationDecision(org,approve,notes,refund,attempt){globalThis.__resendRegistration.sent.push({org,approve,notes,attempt});return globalThis.__resendRegistration.ok}`,
      "@/lib/supabase/server": `export function createAdminClient(){return {from(){const q={select(){return q},eq(){return q},async maybeSingle(){return {data:globalThis.__resendRegistration.org}}};return q}}}`,
    },
  );
  const req = () =>
    new Request("https://example.invalid", {
      method: "POST",
      body: JSON.stringify({
        orgId: state.org.id,
        email: "forged@example.invalid",
        approve: false,
      }),
    });
  assert.equal((await POST(req())).status, 403);
  state.actor = { userId: "verified-platform" };
  state.limited = true;
  assert.equal((await POST(req())).status, 429);
  assert.equal(state.sent.length, 0);
  state.limited = false;
  assert.equal((await POST(req())).status, 200);
  assert.equal(state.sent[0].approve, true);
  assert.match(state.sent[0].attempt, /^[a-f0-9-]{36}$/);
  assert.equal(state.sent[0].org.status, "active");
  state.ok = false;
  assert.equal((await POST(req())).status, 503);
  assert.equal(state.org.status, "active");
  state.ok = true;
  state.org.status = "pending";
  assert.equal((await POST(req())).status, 200);
  assert.equal(state.sent.at(-1).email, "saved@example.invalid");
  state.org.subscription_plan = "basic_monthly";
  assert.equal((await POST(req())).status,409);
});

test("application receipts require the saved plan, correct billing mode and settled invoice, and share one delivery key", async () => {
  const state = (globalThis.__receipt = {
    mail: [],
    org: {
      id: "org",
      name: "Unity",
      cooperative_id: "COOP123",
      status: "pending",
      subscription_plan: "basic_monthly",
    },
    invoice: {
      id: "i",
      organization_id: "org",
      purpose: "registration",
      target_plan: "basic_monthly",
      mode: "live",
      status: "completed",
      provider_id: "123",
      paid_at: "2026-12-15",
    },
  });
  const prior = process.env.PAYSTACK_SECRET_KEY;
  process.env.PAYSTACK_SECRET_KEY = "sk_live_fixture";
  try {
    const { sendConfirmedRegistration } = await bundle(
      "export * from './lib/cooperative-registration-notifications'",
      {
        "@/lib/notification-email": `export async function sendTrackedNotification(input){globalThis.__receipt.mail.push(input);return true}`,
        "@/lib/supabase/server": `export function createAdminClient(){return {from(t){
 const state=globalThis.__receipt; const item=t==="organizations"?state.org:state.invoice;
 let ok=true; const q={select(){return q},order(){return q},limit(){return t==="organization_admins"?{data:[{email:"saved@example.invalid",is_primary:true}]}:q},
 eq(k,v){if(t!=="organization_admins")ok=ok&&item[k]===v;return q},not(k,op,v){ok=ok&&item[k]!==v;return q},async maybeSingle(){return {data:ok?item:null}}};return q}}}`,
      },
    );
    const saved = state.invoice;
    for (const patch of [
      { mode: "test", status: "test" },
      { paid_at: null },
      { provider_id: null },
      { target_plan: "premium_monthly" },
      { purpose: "subscription" },
      { status: "pending" },
      { status: "review_required" },
    ]) {
      state.invoice = { ...saved, ...patch };
      assert.equal(await sendConfirmedRegistration("org"), null);
    }
    assert.equal(state.mail.length, 0);
    state.invoice = saved;
    await sendConfirmedRegistration("org");
    await sendConfirmedRegistration("org");
    assert.equal(state.mail[0].key, state.mail[1].key);
    assert.equal(state.mail[0].email, "saved@example.invalid");
    assert.match(
      state.mail[0].paragraphs.join(" "),
      /confirmed your subscription payment/,
    );
    state.org.status = "active";
    assert.equal(await sendConfirmedRegistration("org"), null);
  } finally {
    if (prior === undefined) delete process.env.PAYSTACK_SECRET_KEY;
    else process.env.PAYSTACK_SECRET_KEY = prior;
    delete globalThis.__receipt;
  }
});
