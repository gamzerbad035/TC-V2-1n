import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { readFileSync, readdirSync, writeFileSync, unlinkSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
const root = new URL("../", import.meta.url).pathname;
async function bundle(entry, mocks = {}) {
  // Next.js enforces this marker during application builds; unit bundles run on Node.
  mocks = { "server-only": "", ...mocks };
  const r = await build({
    stdin: { contents: entry, resolveDir: root, loader: "ts" },
    bundle: true,
    write: false,
    platform: "node",
    format: "esm",
    banner: {
      js: 'import {createRequire} from "node:module"; const require=createRequire(import.meta.url);',
    },
    tsconfig: root + "tsconfig.json",
    jsx: "automatic",
    external: ["react", "react-dom/server", "react/jsx-runtime"],
    plugins: [
      {
        name: "staff-mocks",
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
    root +
    "node_modules/.cache-browser-" +
    Math.random().toString(36).slice(2) +
    ".mjs";
  writeFileSync(file, r.outputFiles[0].text);
  try {
    return await import(pathToFileURL(file).href);
  } finally {
    unlinkSync(file);
  }
}

test("registration payment and review are independent atomic gates; test/unpaid/rejected accounts cannot gain access", async () => {
  const db = new PGlite();
  try {
    await db.exec(readFileSync(root + "tests/fixtures/schema.sql", "utf8"));
    for (const suffix of [
      "professional_admin_communications.sql",
      "verified_subscription_checkout.sql",
      "locked_cooperative_profiles.sql",
      "registration_payment_background_review.sql",
    ]) {
      const name = readdirSync(root + "supabase/migrations").find((name) =>
        name.endsWith("_" + suffix),
      );
      await db.exec(readFileSync(root + "supabase/migrations/" + name, "utf8"));
    }
    const admin = crypto.randomUUID(),
      owner = crypto.randomUUID(),
      org = crypto.randomUUID();
    await db.query(
      "insert into auth.users(id,email) values($1,'platform@example.invalid'),($2,'owner@example.invalid')",
      [admin, owner],
    );
    await db.query(
      "insert into super_admins(user_id,full_name,email,role,status)values($1,'Platform','platform@example.invalid','super_admin','active')",
      [admin],
    );
    async function application() {
      const id = crypto.randomUUID();
      await db.query(
        "insert into organizations(id,name,email,cooperative_id,slug,status,subscription_plan,subscription_status)values($1::uuid,'Applicant',$1::uuid::text,$1::uuid::text,$1::uuid::text,'pending','standard_annual','pending_payment')",
        [id],
      );
      return id;
    }
    async function invoice(id, mode = "live") {
      const ref = "TCPLAN-" + crypto.randomUUID();
      await db.query(
        "insert into cooperative_subscription_invoices(id,organization_id,created_by,reference,target_plan,old_plan,old_status,amount_kobo,duration_days,max_members,max_admins,change_type,mode,purpose)values(gen_random_uuid(),$1,$2,$3,'standard_annual','standard_annual','pending_payment',84000000,365,500,5,'renewal',$4,'registration')",
        [id, owner, ref, mode],
      );
      return ref;
    }
    const get = async (id) =>
      (await db.query("select * from organizations where id=$1", [id])).rows[0];
    const approve = (id, actor = admin) =>
      db.query(
        'select review_cooperative_registration($1,$2,true,\'Background checks and documents verified\', \'{"ip_address":"203.0.113.10","ip_source":"trusted_proxy","user_agent":"fixture browser"}\') result',
        [id, actor],
      );
    const first = await application(),
      ref = await invoice(first);
    await assert.rejects(
      approve(first),
      /successful live registration payment/,
    );
    await assert.rejects(
      db.query(
        "select settle_cooperative_subscription($1,'provider-first',1,'NGN','live')",
        [ref],
      ),
      /does not match/,
    );
    const settle = await db.query(
      "select settle_cooperative_subscription($1,'provider-first',84000000,'NGN','live') result",
      [ref],
    );
    assert.equal(settle.rows[0].result.awaitingApproval, true);
    assert.equal((await get(first)).status, "pending");
    assert.equal((await get(first)).subscription_end_date, null);
    assert.equal(
      (
        await db.query(
          "select settle_cooperative_subscription($1,'provider-first',84000000,'NGN','live') result",
          [ref],
        )
      ).rows[0].result.replayed,
      true,
    );
    await assert.rejects(
      approve(first, owner),
      /Active platform administrator/,
    );
    assert.equal((await approve(first)).rows[0].result.success, true);
    let active = await get(first);
    assert.equal(active.status, "active");
    assert.equal(active.subscription_status, "active");
    assert.ok(
      new Date(active.subscription_end_date) -
        new Date(active.subscription_start_date) >=
        365 * 86400000 - 1000,
    );
    await assert.rejects(approve(first), /already been reviewed/);
    assert.equal(
      String((await get(first)).subscription_end_date),
      String(active.subscription_end_date),
    );
    const audit = (
      await db.query(
        "select * from admin_access_events where organization_id=$1 and event='cooperative.approved'",
        [first],
      )
    ).rows;
    assert.equal(audit.length, 1);
    assert.equal(audit[0].user_id, admin);
    assert.equal(audit[0].user_agent, "fixture browser");
    const test = await application(),
      testRef = await invoice(test, "test");
    await db.query(
      "select settle_cooperative_subscription($1,'provider-test',84000000,'NGN','test')",
      [testRef],
    );
    await assert.rejects(approve(test), /successful live registration payment/);
    assert.equal((await get(test)).status, "pending");
    const rejected = await application(),
      paidRef = await invoice(rejected);
    await db.query(
      "select settle_cooperative_subscription($1,'provider-reject',84000000,'NGN','live')",
      [paidRef],
    );
    const rejection = (
      await db.query(
        "select review_cooperative_registration($1,$2,false,'Background documentation did not meet requirements') result",
        [rejected, admin],
      )
    ).rows[0].result;
    assert.equal(rejection.refundReviewRequired, true);
    assert.equal((await get(rejected)).status, "rejected");
    assert.equal(
      (
        await db.query(
          "select status from cooperative_subscription_invoices where reference=$1",
          [paidRef],
        )
      ).rows[0].status,
      "completed",
    );
    await assert.rejects(approve(rejected), /already been reviewed/);
    const late = await application(),
      lateRef = await invoice(late);
    await db.query(
      "select review_cooperative_registration($1,$2,false,'Application was withdrawn before payment')",
      [late, admin],
    );
    const lateResult = (
      await db.query(
        "select settle_cooperative_subscription($1,'provider-late',84000000,'NGN','live') result",
        [lateRef],
      )
    ).rows[0].result;
    assert.equal(lateResult.reviewRequired, true);
    assert.equal((await get(late)).status, "rejected");
    const trial = await application();
    await db.query(
      "update organizations set subscription_plan='trial' where id=$1",
      [trial],
    );
    assert.equal((await get(trial)).subscription_end_date, null);
    await approve(trial);
    assert.equal((await get(trial)).subscription_status, "trial");
    assert.equal(
      (
        await db.query(
          "select has_function_privilege('authenticated','public.review_cooperative_registration(uuid,uuid,boolean,text,jsonb)','EXECUTE') allowed",
        )
      ).rows[0].allowed,
      false,
    );
  } finally {
    await db.close();
  }
});

test("checkout is bound to an opaque HttpOnly onboarding cookie, resumes one invoice and rejects foreign references", async () => {
  const s = {
    cookie: null,
    session: null,
    org: {
      status: "pending",
      subscription_plan: "premium_annual",
      name: "Applicant",
      cooperative_id: "COOP-TEST",
    },
    invoice: null,
    quotes: [],
    checkouts: [],
    verifies: [],
  };
  globalThis.__onboardingCheckout = s;
  const {
    beginCooperativeOnboarding,
    onboardingSession,
    readCooperativeOnboarding,
    continueCooperativeOnboarding,
  } = await bundle('export * from "./lib/cooperative-onboarding";', {
    "next/headers": `export async function headers(){return new Headers()} export const cookies=async()=>({get:()=>globalThis.__onboardingCheckout.cookie?{value:globalThis.__onboardingCheckout.cookie.value}:undefined,set:(name,value,options)=>{globalThis.__onboardingCheckout.cookie={name,value,options}}})`,
    "@/lib/auth-actions": `export const allowAuthRequest=async()=>true`,
    "@/lib/auth-input": `export const siteUrl=()=>"https://example.invalid"`,
    "@/lib/subscription-billing": `export async function createSubscriptionQuote(actor,target,purpose){const s=globalThis.__onboardingCheckout;s.quotes.push({actor,target,purpose});s.invoice={status:'draft',reference:'TCPLAN-fixture',mode:'live'};return {id:'invoice-a'}};export async function startSubscriptionCheckout(actor,id,callbackUrl){const s=globalThis.__onboardingCheckout;s.checkouts.push({actor,id,callbackUrl});s.invoice.status='pending';return {authorization_url:'https://checkout.paystack.com/fixture',reference:s.invoice.reference}};export async function verifySubscriptionPayment(reference,org){const s=globalThis.__onboardingCheckout;s.verifies.push({reference,org});if(s.failure)throw Object.assign(Error("fixture"),{code:s.failure});s.invoice={...s.invoice,status:'completed',paid_at:new Date().toISOString()}}`,
    "@/lib/supabase/server": `export function createAdminClient(){return {from(table){let changes,filters={};const q={select:()=>q,eq:(key,value)=>{filters[key]=value;return q},is:()=>q,insert:async row=>{globalThis.__onboardingCheckout.session={...row,invoice_id:null,expires_at:'2099-01-01'};return {error:null}},update:row=>{changes=row;return q},maybeSingle:async()=>{const s=globalThis.__onboardingCheckout;if(changes){s.session={...s.session,...changes};return {data:{invoice_id:s.session.invoice_id},error:null}}return {data:s.session?.token_hash===filters.token_hash?s.session:null,error:null}},single:async()=>{const s=globalThis.__onboardingCheckout;return {data:table==='organizations'?s.org:table==='organization_admins'?{email:'owner@example.invalid'}:s.invoice,error:null}}};return q}}}`,
  });
  try {
    assert.equal(await onboardingSession(), null);
    const result = await beginCooperativeOnboarding(
      {
        userId: "owner-a",
        organizationId: "org-a",
        email: "owner@example.invalid",
      },
      "premium_annual",
    );
    assert.equal(
      result.authorization_url,
      "https://checkout.paystack.com/fixture",
    );
    assert.equal(s.cookie.options.httpOnly, true);
    assert.equal(s.cookie.options.sameSite, "lax");
    assert.notEqual(s.cookie.value, s.session.token_hash);
    assert.equal(s.quotes[0].purpose, "registration");
    assert.equal(
      s.checkouts[0].callbackUrl,
      "https://example.invalid/auth/registration-status",
    );
    await continueCooperativeOnboarding("http://127.0.0.1:49199");
    assert.equal(
      s.checkouts[1].callbackUrl,
      "http://127.0.0.1:49199/auth/registration-status",
    );
    assert.equal(s.quotes.length, 1);
    assert.equal(s.checkouts[1].id, "invoice-a");
    await assert.rejects(
      readCooperativeOnboarding("FOREIGN-REF"),
      /does not belong/,
    );
    assert.equal(s.verifies.length, 0);
    const data = await readCooperativeOnboarding("TCPLAN-fixture");
    assert.equal(data.invoice.status, "completed");
    assert.equal(data.paymentState, "verified");
    assert.equal(data.organization.status, "pending");
    assert.equal(data.token_hash, undefined);
    assert.equal(data.user_id, undefined);
    assert.equal(s.verifies[0].org, "org-a");
    await readCooperativeOnboarding("TCPLAN-fixture");
    assert.equal(s.verifies.length, 1);
    s.invoice.status = "pending";
    s.invoice.paid_at = null;
    for (const [code, expected] of [
      ["PAYMENT_PROCESSING", "checking"],
      ["PAYMENT_UNPAID", "unpaid"],
      ["PAYMENT_REVIEW_REQUIRED", "review_required"],
      ["PAYMENT_SAVE_PENDING", "unavailable"],
    ]) {
      s.failure = code;
      const pending = await readCooperativeOnboarding("TCPLAN-fixture");
      assert.equal(pending.paymentState, expected);
      assert.ok(pending.verificationError);
    }
    const before=s.quotes.length;
    s.invoice.expires_at="2001-01-01";
    s.invoice.id="invoice-a";
    s.invoice.amount_kobo=1999900;
    await assert.rejects(continueCooperativeOnboarding(undefined,"",undefined,"other"),/Check payment status/);
    assert.equal(s.quotes.length,before);
    await continueCooperativeOnboarding(undefined,"",undefined,"TCPLAN-fixture");
    assert.equal(s.quotes.length,before+1);
    delete s.failure;
    s.session.expires_at = "2000-01-01";
    assert.equal(await onboardingSession(), null);
  } finally {
    delete globalThis.__onboardingCheckout;
  }
});

test("authentication cleanup preserves every linked account and fails closed when links cannot be checked", async () => {
  const s = { linked: null, error: null, deleted: [] };
  globalThis.__orphanAuth = s;
  const { removeOrphanedAuthUser } = await bundle(
    'export * from "./lib/remove-orphaned-auth-user";',
    {
      "@/lib/supabase/server": `export function createAdminClient(){return {auth:{admin:{deleteUser:async id=>{globalThis.__orphanAuth.deleted.push(id);return {error:null}}}},from(table){const q={select:()=>q,eq:()=>q,then:resolve=>resolve({count:globalThis.__orphanAuth.linked===table?1:0,error:globalThis.__orphanAuth.error})};return q}}}`,
    },
  );
  try {
    for (const table of [
      "super_admins",
      "organization_admins",
      "cooperative_users",
      "members",
    ]) {
      s.linked = table;
      assert.equal(await removeOrphanedAuthUser("protected"), false);
    }
    assert.equal(s.deleted.length, 0);
    s.linked = null;
    s.error = { code: "outage" };
    await assert.rejects(
      removeOrphanedAuthUser("unknown"),
      /could not be verified/,
    );
    assert.equal(s.deleted.length, 0);
    s.error = null;
    assert.equal(await removeOrphanedAuthUser("orphan"), true);
    assert.deepEqual(s.deleted, ["orphan"]);
  } finally {
    delete globalThis.__orphanAuth;
  }
});

test("review API derives the platform actor and approval decision server-side and never emails on a failed decision", async () => {
  const s = { actor: null, calls: [], emails: 0, error: null };
  globalThis.__registrationDecision = s;
  const { reviewRegistration } = await bundle(
    'export {reviewRegistration} from "./lib/registration-review";',
    {
      "next/server": `export const NextResponse={json:(data,init)=>Response.json(data,init)}`,
      "@/lib/console/server": `export const recordAdminEvent=async()=>{throw Error("unexpected trial decision")};export const platformActor=async()=>globalThis.__registrationDecision.actor;export const requestMetadata=()=>({ip_source:'unavailable',user_agent:'reported browser'})`,
      "@/lib/email": `export async function sendEmail(){globalThis.__registrationDecision.emails++;return {success:true}}`,
      "@/lib/cooperative-registration-notifications": `export async function sendRegistrationDecision(){globalThis.__registrationDecision.emails++;return true}`,
      "@/lib/auth-input": `export const siteUrl=()=>"https://example.invalid"`,
      "@/lib/supabase/server": `export function createAdminClient(){return {rpc:async(name,args)=>{const s=globalThis.__registrationDecision;s.calls.push(args);return {error:s.error,data:s.error?null:{success:true,organization:{id:args.p_org,name:'Applicant',cooperative_id:'COOP-TEST'},refundReviewRequired:false}}},from(){const q={select:()=>q,eq:(_,id)=>{q.id=id;return q},maybeSingle:async()=>({data:{id:q.id,status:"pending",registration_type:"cac_ltd"},error:null}),single:async()=>({data:{email:'owner@example.invalid'},error:null})};return q}}}`,
    },
  );
  const body = {
    orgId: crypto.randomUUID(),
    reviewNotes: "Background checks completed with documents",
    userId: "forged",
    approve: false,
  };
  const request = () =>
    new Request("https://example.invalid", {
      method: "POST",
      body: JSON.stringify(body),
    });
  try {
    assert.equal((await reviewRegistration(request(), true)).status, 403);
    assert.equal(s.calls.length, 0);
    s.actor = { userId: "real-platform" };
    s.error = {
      code: "P0001",
      message:
        "A successful live registration payment is required before approval",
    };
    assert.equal((await reviewRegistration(request(), true)).status, 409);
    assert.equal(s.emails, 0);
    assert.equal(s.calls.length, 1);
    s.error = null;
    assert.equal((await reviewRegistration(request(), true)).status, 200);
    assert.equal(s.calls.length, 2);
    assert.equal(s.calls.at(-1).p_actor, "real-platform");
    assert.equal(s.calls.at(-1).p_approve, true);
    assert.equal(s.emails, 1);
  } finally {
    delete globalThis.__registrationDecision;
  }
});
