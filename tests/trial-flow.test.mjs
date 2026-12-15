import { test } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { build } from "esbuild";
import { readFileSync, readdirSync, writeFileSync, unlinkSync } from "node:fs";
import { pathToFileURL } from "node:url";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
const root = new URL("../", import.meta.url).pathname;
async function bundle(entry, mocks = {}) {
  mocks = { "server-only": "", ...mocks };
  const r = await build({
    stdin: { contents: entry, resolveDir: root, loader: "ts" },
    bundle: true,
    write: false,
    platform: "node",
    format: "esm",
    jsx: "automatic",
    banner: {
      js: 'import {createRequire} from "node:module";const require=createRequire(import.meta.url);',
    },
    external: ["react", "react/jsx-runtime"],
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
  const file =
    root + "node_modules/.trial-test-" + crypto.randomUUID() + ".mjs";
  writeFileSync(file, r.outputFiles[0].text);
  try {
    return await import(pathToFileURL(file).href);
  } finally {
    unlinkSync(file);
  }
}
test("legacy pending trials require explicit review and enforce capacity, expiry and renewal rules", async () => {
  const db = new PGlite();
  try {
    await db.exec(readFileSync(root + "tests/fixtures/schema.sql", "utf8"));
    await db.exec(readFileSync(root + "tests/fixtures/triggers.sql", "utf8"));
    // Reproduce the old production-only trigger that skipped verification and omitted dates.
    await db.exec(`
      create function public.legacy_trial_activation() returns trigger language plpgsql as $$
      begin
        if new.subscription_plan='trial' and new.status='pending' then
          new.status:='active'; new.subscription_status:='trial';
        end if;
        return new;
      end $$;
      create trigger trg_auto_approve_trial before insert on public.organizations
      for each row execute function public.legacy_trial_activation();
    `);
    for (const file of readdirSync(root + "supabase/migrations").sort())
      await db.exec(readFileSync(root + "supabase/migrations/" + file, "utf8"));
    const admin = crypto.randomUUID();
    await db.query(
      "insert into auth.users(id,email)values($1,'platform@example.invalid')",
      [admin],
    );
    await db.query(
      "insert into super_admins(user_id,email,full_name,role,status)values($1,'platform@example.invalid','Platform','super_admin','active')",
      [admin],
    );
    async function org() {
      const id = crypto.randomUUID();
      await db.query(
        "insert into organizations(id,name,email,slug,cooperative_id,status,subscription_plan,subscription_status,subscription_start_date,subscription_end_date)values($1::uuid,'Trial','trial@example.invalid',$1::uuid::text,$1::uuid::text,'pending','trial','pending_payment',null,null)",
        [id],
      );
      return id;
    }
    const trial = await org();
    assert.equal(
      (
        await db.query(
          "select subscription_start_date from organizations where id=$1",
          [trial],
        )
      ).rows[0].subscription_start_date,
      null,
    );
    await db.query(
      "select review_cooperative_registration($1,$2,true,'Background review completed successfully')",
      [trial, admin],
    );
    const approved = (
      await db.query(
        "select *,extract(epoch from subscription_end_date-subscription_start_date)::int seconds from organizations where id=$1",
        [trial],
      )
    ).rows[0];
    assert.equal(approved.status, "active");
    assert.equal(approved.subscription_status, "trial");
    assert.equal(approved.seconds, 604800);
    await assert.rejects(
      () =>
        db.query(
          "select review_cooperative_registration($1,$2,true,'Do not reset the trial duration')",
          [trial, admin],
        ),
      /already been reviewed/,
    );
    for (let i = 0; i < 10; i++)
      await db.query(
        "insert into members(organization_id,member_id,email,full_name,status)values($1,$2,$3,'Member','pending')",
        [trial, "TRIAL" + i, "trial" + i + "@example.invalid"],
      );
    await assert.rejects(
      () =>
        db.query(
          "insert into members(organization_id,member_id,email,full_name)values($1,'EXTRA','extra@example.invalid','Extra')",
          [trial],
        ),
      /up to 10 members/,
    );
    await db.query(
      "update organizations set subscription_plan='basic_monthly',subscription_status='active' where id=$1",
      [trial],
    );
    await db.query(
      "insert into members(organization_id,member_id,email,full_name)values($1,'PAID','paid@example.invalid','Paid')",
      [trial],
    );
    assert.equal(
      (
        await db.query(
          "select count(*)::int n from members where organization_id=$1",
          [trial],
        )
      ).rows[0].n,
      11,
    );
    const recent = await org();
    await db.query(
      "update organizations set status='active',subscription_status='trial',subscription_start_date=now()-interval '2 days' where id=$1",
      [recent],
    );
    assert.equal(
      (
        await db.query("select expire_cooperative_subscription($1) result", [
          recent,
        ])
      ).rows[0].result.fixed,
      true,
    );
    assert.equal(
      (
        await db.query(
          "select extract(epoch from subscription_end_date-subscription_start_date)::int seconds from organizations where id=$1",
          [recent],
        )
      ).rows[0].seconds,
      604800,
    );
    const old = await org();
    await db.query(
      "update organizations set status='active',subscription_status='trial',subscription_start_date=now()-interval '10 days' where id=$1",
      [old],
    );
    assert.equal(
      (
        await db.query("select expire_cooperative_subscription($1) result", [
          old,
        ])
      ).rows[0].result.expired,
      true,
    );
    assert.equal(
      (
        await db.query("select expire_cooperative_subscription($1) result", [
          old,
        ])
      ).rows[0].result,
      null,
    );
    assert.equal(
      (
        await db.query(
          "select count(*)::int n from admin_access_events where organization_id=$1 and event='subscription.expired'",
          [old],
        )
      ).rows[0].n,
      1,
    );
    // A renewal completed after the cron read wins: fresh terms cannot be expired.
    await db.query(
      "update organizations set subscription_status='active',subscription_end_date=now()+interval '30 days' where id=$1",
      [old],
    );
    assert.equal(
      (
        await db.query("select expire_cooperative_subscription($1) result", [
          old,
        ])
      ).rows[0].result,
      null,
    );
    const scheduled = await org();
    await db.query(
      "update organizations set status='active',subscription_plan='premium_monthly',subscription_status='active',subscription_end_date=now()-interval '1 day',scheduled_subscription_plan='basic_monthly',scheduled_subscription_start=now()-interval '1 day',scheduled_subscription_end=now()+interval '29 days' where id=$1",
      [scheduled],
    );
    assert.equal(
      (
        await db.query("select expire_cooperative_subscription($1) result", [
          scheduled,
        ])
      ).rows[0].result,
      null,
    );
    assert.equal(
      (
        await db.query(
          "select subscription_plan from organizations where id=$1",
          [scheduled],
        )
      ).rows[0].subscription_plan,
      "basic_monthly",
    );
    const broken = await org();
    await db.query(
      "update organizations set status='active',subscription_status='trial',subscription_start_date=now()-interval '10 days',subscription_end_date=now()-interval '3 days' where id=$1",
      [broken],
    );
    await db.exec(
      "create function fail_expiry_audit()returns trigger language plpgsql as $$begin if new.event='subscription.expired' then raise exception 'Audit unavailable';end if;return new;end$$;create trigger fail_expiry before insert on admin_access_events for each row execute function fail_expiry_audit();",
    );
    await assert.rejects(
      () => db.query("select expire_cooperative_subscription($1)", [broken]),
      /Audit unavailable/,
    );
    assert.equal(
      (
        await db.query(
          "select subscription_status from organizations where id=$1",
          [broken],
        )
      ).rows[0].subscription_status,
      "trial",
    );
    assert.equal(
      (
        await db.query(
          "select has_function_privilege('authenticated','expire_cooperative_subscription(uuid)','EXECUTE') allowed",
        )
      ).rows[0].allowed,
      false,
    );
  } finally {
    await db.close();
  }
});
test("trial entitlements offer ten members and one owner, without paid staff, SMS or advanced reporting access", async () => {
  const m = await bundle(
    `export {SUBSCRIPTION_PLANS} from './lib/utils/subscription';export {getSubscriptionLimits,canAddMember,canSendSMS,canAccessAdvancedReporting} from './lib/utils/subscription-access';export {staffPlan} from './lib/staff-permissions'`,
  );
  assert.equal(m.SUBSCRIPTION_PLANS.trial.durationDays, 7);
  assert.equal(m.SUBSCRIPTION_PLANS.trial.priceKobo, 0);
  const limits = m.getSubscriptionLimits("trial");
  assert.equal(limits.maxMembers, 10);
  assert.equal(limits.maxAdmins, 1);
  assert.equal(limits.hasDataExport, false);
  assert.equal(m.staffPlan("trial").enabled, false);
  assert.equal(
    m.canAddMember({ subscription_plan: "trial" }, 9).canAccess,
    true,
  );
  assert.equal(
    m.canAddMember({ subscription_plan: "trial" }, 10).canAccess,
    false,
  );
  assert.equal(
    m.canSendSMS({ subscription_plan: "trial" }, 0).canAccess,
    false,
  );
  assert.equal(
    m.canAccessAdvancedReporting({ subscription_plan: "trial" }).canAccess,
    false,
  );
});
test("choosing trial registration prepares the status session and never starts payment checkout", async () => {
  const state = (globalThis.__trialOnboard = {
    checkout: 0,
    cookies: [],
    rows: [],
  });
  const { beginCooperativeOnboarding } = await bundle(
    `export {beginCooperativeOnboarding} from './lib/cooperative-onboarding'`,
    {
      "@/lib/supabase/server": `export function createAdminClient(){return {from(){return {async insert(row){globalThis.__trialOnboard.rows.push(row);return {error:null}}}}}}`,
      "next/headers": `export async function headers(){return new Headers()} export async function cookies(){return {set:(...args)=>globalThis.__trialOnboard.cookies.push(args)}}`,
      "@/lib/auth-actions": `export async function allowAuthRequest(){return true}`,
      "@/lib/subscription-billing": `export async function createSubscriptionQuote(){globalThis.__trialOnboard.checkout++;throw Error('Trial must not pay')}export async function startSubscriptionCheckout(){}export async function verifySubscriptionPayment(){}`,
    },
  );
  assert.deepEqual(
    await beginCooperativeOnboarding(
      {
        userId: crypto.randomUUID(),
        organizationId: crypto.randomUUID(),
        email: "owner@example.invalid",
      },
      "trial",
    ),
    { statusUrl: "/auth/registration-status" },
  );
  assert.equal(state.checkout, 0);
  assert.equal(state.rows.length, 1);
  assert.equal(state.cookies[0][2].httpOnly, true);
});
test("member subscription expiry blocks business requests with a clear renewal route, while account security and sign-out remain available", async () => {
  const state = (globalThis.__trialAccess = {
    end: "2099-01-01",
    status: "trial",
    error: false,
  });
  const db = `export function createAdminClient(){return {from(){const q={select(){return q},eq(){return q},async maybeSingle(){return {data:{subscription_status:globalThis.__trialAccess.status,subscription_end_date:globalThis.__trialAccess.end},error:globalThis.__trialAccess.error?{}:null}}};return q}}}`;
  const { updateSession } = await bundle(
    `export {updateSession} from './lib/supabase/proxy'`,
    {
      "@/lib/browser-account": `export async function getBrowserAccount(){return null}`,
      "@/lib/member-auth": `export async function getMemberSession(){return {memberId:'member',organizationId:'org'}}`,
      "@/lib/staff-auth": `export async function getStaffSession(){return null}`,
      "@/lib/platform-access": `export async function verifiedPlatformActor(){return null}export function isTemporaryAuthError(){return false}export const PLATFORM_LOGIN='/login',PLATFORM_ACCESS_UNAVAILABLE='Unavailable'`,
      "@/lib/cooperative-access": `export const COOPERATIVE_LOGIN_COOKIE='scope';export async function cooperativeLoginScope(){return null}export async function cooperativeMfaSatisfied(){return true}`,
      "./server": db,
      "@/lib/supabase/server": db,
      "@supabase/ssr": `export function createServerClient(){return {auth:{getUser:async()=>({data:{user:null}})}}}`,
      "next/server": `export class NextResponse extends Response {constructor(body,init){super(body,init);this.cookies={getAll:()=>[],set(){}}}static next(){return new NextResponse(null,{status:200})}static json(b,o){return new NextResponse(JSON.stringify(b),o)}static redirect(u){return new NextResponse(null,{status:307,headers:{location:String(u)}})}}`,
    },
  );
  const request = (path) => {
    const r = new Request("https://example.invalid" + path);
    r.nextUrl = new URL(r.url);
    r.cookies = { getAll: () => [], get: () => undefined };
    return r;
  };
  assert.equal(
    (await updateSession(request("/api/member/savings"))).status,
    200,
  );
  state.end = "2020-01-01";
  assert.equal(
    (await updateSession(request("/api/member/savings"))).status,
    403,
  );
  assert.match(
    (await updateSession(request("/member/savings"))).headers.get("location"),
    /cooperative-paused/,
  );
  for (const path of [
    "/member/cooperative-paused",
    "/member/profile",
    "/api/member/session",
    "/api/member/logout",
  ])
    assert.equal((await updateSession(request(path))).status, 200, path);
  state.end = null;
  assert.equal(
    (await updateSession(request("/api/member/wallet"))).status,
    403,
  );
  state.error = true;
  assert.equal(
    (await updateSession(request("/api/member/wallet"))).status,
    503,
  );
});
test("public trial calls to action lead directly to registration, while signed-in accounts open their existing workspace", async () => {
  const mocks = {
    "next/link": `import React from 'react';export const useLinkStatus=()=>({pending:false});export default function Link({children,...props}){return React.createElement('a',props,children)}`,
    "next/image": `import React from 'react';export default function Image({fill,priority,...props}){return React.createElement('img',props)}`,
    "@/components/ui/button": `import React from 'react';export function Button({children,asChild,...props}){return asChild?children:React.createElement('button',props,children)}`,
  };
  const { Hero, CtaBanner } = await bundle(
    `export {Hero} from './components/landing/hero';export {CtaBanner} from './components/landing/cta-banner'`,
    mocks,
  );
  for (const Component of [Hero, CtaBanner]) {
    const publicHTML = renderToStaticMarkup(React.createElement(Component));
    assert.match(publicHTML, /href="\/auth\/register-org\?plan=trial"/);
    assert.doesNotMatch(publicHTML, /Request a Demo/);
    const signed = renderToStaticMarkup(
      React.createElement(Component, { accountUrl: "/member/dashboard" }),
    );
    assert.match(signed, /href="\/member\/dashboard"/);
    assert.doesNotMatch(signed, /href="\/auth\/register-org/);
  }
});
test("expiry cron emails only committed expirations, skips renewed rows and reports partial failures for safe retry", async () => {
  const state = (globalThis.__trialCron = { emails: [], calls: [] });
  const previous = process.env.CRON_SECRET;
  process.env.CRON_SECRET = "fixture-cron-secret";
  try {
    const { GET } = await bundle(
      `export {GET} from './app/api/cron/check-expired-trials/route'`,
      {
        "next/server": `export const NextResponse={json:(b,o)=>Response.json(b,o)}`,
        "@/lib/cooperative-registration-notifications":`export async function primaryRegistrationEmail(){return 'owner@example.invalid'}`,
        "@/lib/notification-email": `export async function sendTrackedNotification(input){globalThis.__trialCron.emails.push(input)}`,
        "@/lib/supabase/server": `export function createAdminClient(){return {from(){const q={select(){return q},in(){return q},or(){return q},async limit(){return {data:[{id:'expired'},{id:'renewed'},{id:'failure'}]}}};return q},async rpc(name,args){globalThis.__trialCron.calls.push(args.p_org);return args.p_org==='failure'?{error:{code:'outage'}}:{data:args.p_org==='renewed'?null:{expired:true,fixed:true,email:'owner@example.invalid',name:'Coop',plan:'trial',end_date:'2026-01-01'}}}}}`,
      },
    );
    assert.equal(
      (await GET(new Request("https://example.invalid"))).status,
      401,
    );
    assert.equal(state.calls.length, 0);
    const response = await GET(
      new Request("https://example.invalid", {
        headers: { authorization: "Bearer fixture-cron-secret" },
      }),
    );
    assert.equal(response.status, 503);
    const result = await response.json();
    assert.equal(result.results.expired, 1);
    assert.equal(result.results.failed, 1);
    assert.equal(state.emails.length, 1);
    assert.equal(state.emails[0].email,"owner@example.invalid");
    assert.match(state.emails[0].key, /expired:expired:/);
  } finally {
    if (previous === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = previous;
  }
});
