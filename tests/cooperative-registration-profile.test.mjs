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

const registration = {
  portalSubdomain: "example-cooperative",
  orgName: "Test Cooperative",
  orgType: "staff",
  yearEstablished: "2015",
  primarySector: "Education",
  businessDescription: "We provide savings and loans to teachers.",
  registrationType: "coop_state",
  registrationNumber: "REG-12345",
  issuingAuthority: "State Ministry",
  dateOfRegistration: "2016-01-20",
  officialEmail: "office@example.invalid",
  officialPhone: "+2348012345678",
  street: "12 Test Street",
  city: "Lagos",
  lga: "Ikeja",
  state: "Lagos",
  country: "Nigeria",
  adminName: "Test Owner",
  adminRole: "President",
  adminPhone: "+2348012345679",
  adminDateOfBirth: "1980-02-20",
  adminEmail: "owner@example.invalid",
  password: "Strong!Password49",
  subscriptionPlan: "standard_annual",
};

test("every cooperative profile field is required, preserved and frozen separately from operational preferences", async () => {
  const {
    registrationProfile,
    cooperativeProfileSchema,
    profileAliases,
    cooperativeLanding,
  } = await bundle('export * from "./lib/cooperative-profile";');
  const p = registrationProfile(registration);
  assert.equal(p.success, true);
  assert.equal(p.data.year_established, 2015);
  assert.equal(
    profileAliases(p.data).address,
    "12 Test Street, Lagos, Ikeja, Lagos, Nigeria",
  );
  assert.equal(p.data.social_links, "");
  assert.equal(
    registrationProfile({ ...registration, businessDescription: "   " })
      .success,
    false,
  );
  assert.equal(
    registrationProfile({
      ...registration,
      socialLinks:
        "https://www.instagram.com/schoolcoop\nhttps://x.com/schoolcoop",
    }).data.social_links.split("\n").length,
    2,
  );
  for (const link of [
    "javascript:alert(1)",
    "https://x.com.example.invalid/coop",
    "https://bad@instagram.com/coop",
    "https://facebook.com/",
  ])
    assert.equal(
      registrationProfile({ ...registration, socialLinks: link }).success,
      false,
    );
  for (const key of Object.keys(p.data).filter((key) => key !== "social_links"))
    assert.equal(
      cooperativeProfileSchema.safeParse({ ...p.data, [key]: "" }).success,
      false,
      key,
    );
  assert.equal(
    registrationProfile({ ...registration, dateOfRegistration: "2020-02-31" })
      .success,
    false,
  );
  assert.equal(
    cooperativeLanding({
      subscription_status: "pending_payment",
      subscription_end_date: null,
    }),
    "/auth/cooperative/subscription",
  );
  assert.equal(
    cooperativeLanding({
      subscription_status: "active",
      subscription_end_date: "2099-01-01",
    }),
    "/auth/cooperative",
  );
});

test("verified registration gates paid access and starts a seven-day trial without checkout", async () => {
  const s = { rows: [], authCalls: 0, mail: [] };
  globalThis.__profileRegistration = s;
  const { POST } = await bundle(
    'export {POST} from "./app/api/cooperative/register/route";',
    {
      "@/lib/turnstile": "export const guardTurnstile=async()=>null",
      "@/lib/offer-price": "export const offerPrice=async()=>{throw Error()}",
      "@/lib/cac-storage":
        "export async function readDocuments(){return {files:{}}}export function stageDocuments(){return {id:crypto.randomUUID(),upload:async()=>{},discard:async()=>{}}}",
      "next/server": `export const after=()=>{};export const NextResponse={json:(data,init)=>Response.json(data,init)}`,
      "@/lib/auth-actions": `export const allowAuthRequest=async()=>true`,
      "@/lib/cooperative-email-code": `export const registrationPhoneVerified=async()=>globalThis.__profileRegistration?.phone!==false;export const registrationEmailVerified=async()=>globalThis.__profileRegistration.verified!==false;export const clearRegistrationEmail=async()=>{}`,
      "@/lib/cooperative-registration-notifications": `export async function sendRegistrationOpened(org,email,trial){globalThis.__profileRegistration.mail.push(trial);return true}`,
      "@/lib/cooperative-onboarding": `export async function beginCooperativeOnboarding(actor,plan){return {authorization_url:plan==='trial'?undefined:'https://checkout.paystack.com/fixture',statusUrl:'/auth/registration-status'}}`,
      "@/lib/email": `export const sendEmail=async()=>({success:true});export const emailTemplates={}`,
      "@/lib/supabase/admin": `export function createAdminClient(){return {rpc:async()=>({data:true,error:null}),auth:{admin:{createUser:async()=>{globalThis.__profileRegistration.authCalls++;return {data:{user:{id:'owner-id'}},error:null}},deleteUser:async()=>{},generateLink:async()=>({data:{properties:{hashed_token:'fixture'}},error:null})}},from(table){let row;const q={select:()=>q,eq:()=>q,insert:value=>{row=value;globalThis.__profileRegistration.rows.push({table,row});return q},maybeSingle:async()=>({data:null,error:null}),single:async()=>({data:{id:'org-id',...row},error:null}),then:resolve=>resolve({error:null})};return q}}}`,
    },
  );
  const prior = process.env.NEXT_PUBLIC_SITE_URL;
  process.env.NEXT_PUBLIC_SITE_URL = "https://example.invalid";
  const request = (body) =>
    new Request("https://example.invalid/api/cooperative/register", {
      method: "POST",
      body: JSON.stringify(body),
    });
  try {
    assert.equal(
      (await POST(request({ ...registration, city: "" }))).status,
      400,
    );
    assert.equal(s.authCalls, 0);
    s.verified = false;
    assert.equal((await POST(request(registration))).status, 403);
    assert.equal(
      (await POST(request({ ...registration, subscriptionPlan: "trial" })))
        .status,
      403,
    );
    assert.equal(s.authCalls, 0);
    s.verified = true;
    s.phone = false;
    assert.equal((await POST(request(registration))).status, 403);
    assert.equal(s.authCalls, 0);
    s.phone = true;
    let response = await POST(
      request({ ...registration, socialLinks: "https://x.com/schoolcoop" }),
    );
    assert.equal(response.status, 200);
    let result = await response.json();
    assert.equal(result.status, "pending");
    assert.equal(result.checkoutUrl, "https://checkout.paystack.com/fixture");
    assert.equal(result.isTrial, false);
    assert.deepEqual(s.mail, []);
    assert.equal(result.confirmationEmailSent, false);
    let org = s.rows.find((x) => x.table === "organizations").row;
    assert.equal(org.business_description, registration.businessDescription);
    assert.equal(org.social_links, "https://x.com/schoolcoop");
    assert.equal(org.status, "pending");
    assert.equal(org.subscription_status, "pending_payment");
    assert.equal(org.subscription_end_date, null);
    assert.equal(org.subscription_start_date, null);
    assert.equal(org.registration_number, "REG-12345");
    assert.equal(org.office_lga, "Ikeja");
    assert.equal(org.organization_type, "staff");
    s.rows = [];
    response = await POST(
      request({
        ...registration,
        subscriptionPlan: "trial",
        subscription_end_date: "2099-01-01",
      }),
    );
    assert.equal(response.status, 200);
    org = s.rows.find((x) => x.table === "organizations").row;
    result = await response.json();
    assert.equal(result.checkoutUrl, undefined);
    assert.deepEqual(s.mail, [true]);
    assert.equal(result.status, "active");
    assert.equal(result.trialEndDate, org.subscription_end_date);
    assert.equal(org.subscription_status, "trial");
    assert.equal(org.approved_at, org.subscription_start_date);
    assert.ok(
      Math.abs(Date.now() - Date.parse(org.subscription_start_date)) < 60000,
    );
    assert.equal(
      Date.parse(org.subscription_end_date) -
        Date.parse(org.subscription_start_date),
      604800000,
    );
    assert.equal(
      s.rows.find((x) => x.table === "cooperative_wallets").row.balance,
      0,
    );
  } finally {
    if (prior === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
    else process.env.NEXT_PUBLIC_SITE_URL = prior;
    delete globalThis.__profileRegistration;
  }
});

test("profile locking rejects direct authenticated edits while preserving billing writes and authorized server corrections", async () => {
  const db = new PGlite();
  try {
    await db.exec(readFileSync(root + "tests/fixtures/schema.sql", "utf8"));
    await db.exec(
      readFileSync(
        root +
          "supabase/migrations/" +
          readdirSync(root + "supabase/migrations").find((name) =>
            name.endsWith("_locked_cooperative_profiles.sql"),
          ),
        "utf8",
      ),
    );
    const id = crypto.randomUUID();
    await db.query(
      "insert into organizations(id,name,email,cooperative_id,slug,status,subscription_plan,subscription_status)values($1,'Original','original@example.invalid','COOP-LOCK','lock','active','standard_annual','pending_payment')",
      [id],
    );
    await db.exec(
      'grant select,update on public.organizations to authenticated,service_role;set role authenticated;set request.jwt.claims=\'{"role":"authenticated"}\'',
    );
    await assert.rejects(
      db.query("update organizations set name='Unauthorized' where id=$1", [
        id,
      ]),
      /profile details are locked/,
    );
    await db.query(
      "update organizations set subscription_status='expired' where id=$1",
      [id],
    );
    await db.exec(
      'reset role;set role service_role;set request.jwt.claims=\'{"role":"service_role"}\'',
    );
    await db.query("update organizations set name='Corrected' where id=$1", [
      id,
    ]);
    await db.exec("reset role");
    assert.equal(
      (await db.query("select name from organizations where id=$1", [id]))
        .rows[0].name,
      "Corrected",
    );
  } finally {
    await db.close();
  }
});

test("cooperative settings reject profile fields even with valid sessions; only a verified platform actor can correct them", async () => {
  const state = { writes: [], platform: null };
  globalThis.__profileEdit = state;
  const mocks = {
    "next/server": `export const after=()=>{};export const NextResponse={json:(data,init)=>Response.json(data,init)}`,
    "@/lib/console/server": `export const cooperativeActor=async()=>({organizationId:'org-a',isOwner:true});export const platformActor=async()=>globalThis.__profileEdit.platform;export async function recordAdminEvent(){return true}`,
    "@/lib/supabase/server": `export function createAdminClient(){return {from(){const q={select:()=>q,eq:()=>q,maybeSingle:async()=>({data:{name:'Old name',registration_type:'coop_state'},error:null}),update:data=>{globalThis.__profileEdit.writes.push(data);return q},then:resolve=>resolve({error:null})};return q}}}`,
    "@/lib/supabase/admin": `export function createAdminClient(){throw Error('Profile writes must be rejected before database access')}`,
  };
  const request = (body) =>
    new Request("https://example.invalid", {
      method: "POST",
      body: JSON.stringify(body),
    });
  // The route obtains its server client before parsing, but must never execute an update.
  mocks["@/lib/supabase/admin"] = mocks["@/lib/supabase/server"];
  const settings = await bundle(
    'export {POST} from "./app/api/cooperative/update-settings/route";',
    mocks,
  );
  assert.equal(
    (
      await settings.POST(
        request({ organizationId: "org-a", name: "New name" }),
      )
    ).status,
    403,
  );
  assert.equal(state.writes.length, 0);
  const admin = await bundle(
    'export {PATCH} from "./app/api/super_admin/organizations/[id]/profile/route";',
    mocks,
  );
  const context = { params: Promise.resolve({ id: crypto.randomUUID() }) };
  assert.equal((await admin.PATCH(request({}), context)).status, 403);
  state.platform = {
    userId: "platform",
    kind: "platform",
    email: "admin@example.invalid",
    organizationId: null,
  };
  const { registrationProfile } = await bundle(
    'export {registrationProfile} from "./lib/cooperative-profile";',
  );
  assert.equal(
    (
      await admin.PATCH(
        request({
          profile: registrationProfile(registration).data,
          reason: "Correct verified address",
        }),
        context,
      )
    ).status,
    200,
  );
  assert.equal(state.writes[0].email, "office@example.invalid");
  assert.equal(state.writes[0].status, undefined);
  delete globalThis.__profileEdit;
});

test("a new unpaid cooperative activates once only after live verified settlement, with no manual approval or paid time before payment", async () => {
  const db = new PGlite();
  try {
    await db.exec(readFileSync(root + "tests/fixtures/schema.sql", "utf8"));
    for (const file of [
      "20261018120121_professional_admin_communications.sql",
      "20261019163155_verified_subscription_checkout.sql",
      readdirSync(root + "supabase/migrations").find((name) =>
        name.endsWith("_locked_cooperative_profiles.sql"),
      ),
    ])
      await db.exec(readFileSync(root + "supabase/migrations/" + file, "utf8"));
    const org = crypto.randomUUID(),
      user = crypto.randomUUID();
    await db.query(
      "insert into auth.users(id,email)values($1,'owner@example.invalid')",
      [user],
    );
    await db.query(
      "insert into organizations(id,name,email,cooperative_id,slug,status,subscription_plan,subscription_status,subscription_start_date,subscription_end_date)values($1,'New cooperative','new@example.invalid','COOP-NEW','new','active','standard_annual','pending_payment',null,null)",
      [org],
    );
    const reference = "TCPLAN-" + crypto.randomUUID();
    await db.query(
      "insert into cooperative_subscription_invoices(id,organization_id,created_by,reference,target_plan,old_plan,old_status,old_end_date,amount_kobo,duration_days,max_members,max_admins,change_type,mode)values(gen_random_uuid(),$1,$2,$3,'standard_annual','standard_annual','pending_payment',null,7000000,365,500,5,'renewal','live')",
      [org, user, reference],
    );
    const get = async () =>
      (
        await db.query(
          "select subscription_status,subscription_end_date from organizations where id=$1",
          [org],
        )
      ).rows[0];
    assert.equal((await get()).subscription_end_date, null);
    await assert.rejects(
      db.query(
        "select settle_cooperative_subscription($1,'provider-id',1,'NGN','live')",
        [reference],
      ),
      /does not match/,
    );
    assert.equal((await get()).subscription_status, "pending_payment");
    const result = (
      await db.query(
        "select settle_cooperative_subscription($1,'provider-id',7000000,'NGN','live') result",
        [reference],
      )
    ).rows[0].result;
    assert.equal(result.success, true);
    assert.equal((await get()).subscription_status, "active");
    const end = String((await get()).subscription_end_date);
    assert.equal(
      (
        await db.query(
          "select settle_cooperative_subscription($1,'provider-id',7000000,'NGN','live') result",
          [reference],
        )
      ).rows[0].result.replayed,
      true,
    );
    assert.equal(String((await get()).subscription_end_date), end);
  } finally {
    await db.close();
  }
});

test("Cooperative-only registration requires distinct private documents and rolls back failed uploads", async () => {
  const state = {
    files: new Map(),
    authCalls: 0,
    rows: [],
    verified: false,
    bucket: null,
  };
  const storage = {
    getBucket: async () => ({ data: state.bucket, error: !state.bucket }),
    createBucket: async (_, options) => {
      state.bucket = options;
    },
    from: () => ({
      upload: async (key, data, options) => {
        if (key.endsWith(state.failKind)) return { error: true };
        state.files.set(key, new Blob([data], { type: options.contentType }));
        return { error: null };
      },
      remove: async (paths) => {
        paths.forEach((p) => state.files.delete(p));
        return { error: null };
      },
      download: async (key) => ({ data: state.files.get(key) }),
    }),
  };
  globalThis.__cac = {
    state,
    client: {
      storage,
      rpc: async () => ({ data: true }),
      auth: {
        admin: {
          createUser: async () => {
            state.authCalls++;
            return state.failAuth
              ? { error: { message: "unavailable" } }
              : { data: { user: { id: "owner" } } };
          },
        },
      },
      from: (table) => {
        let row;
        const q = {
          select: () => q,
          eq: () => q,
          maybeSingle: async () => ({ data: state.reviewOrg }),
          insert: (value) => {
            row = value;
            if (table === "organizations") state.rows.push(row);
            return q;
          },
          single: async () => ({ data: row }),
          then: (resolve) => resolve({ error: null }),
        };
        return q;
      },
    },
  };
  const mocks = {
    "@/lib/offer-price": "export const offerPrice=async()=>{throw Error()}",
    "next/server":
      "export const after=()=>{}; export const NextResponse=Response;",
    "@/lib/turnstile": "export const guardTurnstile=async()=>null",
    "@/lib/cooperative-account-setup":
      "export const ensureCooperativeAccount=async()=>{}",
    "@/lib/cooperative-registration-notifications":
      "export const sendRegistrationOpened=async()=>true",
    "@/lib/cooperative-onboarding":
      "export const beginCooperativeOnboarding=async()=>({})",
    "@/lib/cooperative-email-code":
      "export const registrationPhoneVerified=async()=>globalThis.__profileRegistration?.phone!==false;export const registrationEmailVerified=async()=>globalThis.__cac.state.verified;export const clearRegistrationEmail=async()=>{}",
    "@/lib/auth-actions": "export const allowAuthRequest=async()=>true",
    "@/lib/supabase/admin":
      "export const createAdminClient=()=>globalThis.__cac.client",
    "@/lib/supabase/server":
      "export const createAdminClient=()=>globalThis.__cac.client",
    "@/lib/console/server":
      "export const platformActor=async()=>globalThis.__cac.state.actor;export const recordAdminEvent=async()=>globalThis.__cac.state.audit",
  };
  try {
    const { POST, GET } = await bundle(
      'export { POST } from "./app/api/cooperative/register/route"; export { GET } from "./app/api/super_admin/organizations/[id]/documents/[kind]/route";',
      mocks,
    );
    const submit = (type, number, kinds, content = {}) => {
      const payload = JSON.stringify({
        ...registration,
        registrationType: type,
        registrationNumber: number,
      });
      const form = new FormData();
      form.set("payload", payload);
      for (const key of kinds || [])
        form.append(
          key,
          new Blob([content[key] ?? `%PDF-1.4\n${key}\n%%EOF`], {
            type: "application/pdf",
          }),
          "untrusted.pdf",
        );
      return POST(
        new Request("https://example.invalid/api/cooperative/register", {
          method: "POST",
          body: kinds ? form : payload,
        }),
      );
    };
    const docs = ["certificate", "bylaws", "resolution"];
    const valid = ["coop_state", "KD/2026/123", docs];
    assert.equal((await submit(...valid)).status, 403);
    assert.equal(state.bucket, null);
    state.verified = true;
    for (const args of [
      ["cac_bn", "123456", ["certificate"]],
      ["cac_ltd", "123456", ["certificate", "statusReport", "memart"]],
      ["state", "123456", docs],
      ["union", "123456", docs],
      ["coop_state", "BN 123456", docs],
      ["coop_state", "RC1234567", docs],
      ["coop_state", "123456"],
      ["coop_state", "123456", docs.slice(0, 2)],
      [...valid, { certificate: "not a pdf" }],
      [...valid, { certificate: new Uint8Array(4000001) }],
      [...valid, { resolution: "%PDF-1.4\ncertificate\n%%EOF" }],
      ["coop_union", "123456", [...docs, "certificate"]],
      ["coop_federal", "123456", [...docs, "memart"]],
    ])
      assert.equal((await submit(...args)).status, 400, args[0]);
    assert.equal(state.bucket, null);
    for (const kind of ["bylaws", "resolution", "application.json"]) {
      state.failKind = kind;
      assert.equal((await submit(...valid)).status, 503);
      assert.equal(state.files.size, 0);
    }
    assert.equal(state.bucket.public, false);
    state.bucket.public = true;
    assert.equal((await submit(...valid)).status, 503);
    assert.equal(state.authCalls, 0);
    state.bucket.public = false;
    state.failKind = null;
    state.failAuth = true;
    assert.equal((await submit(...valid)).status, 409);
    assert.equal(state.files.size, 0);
    state.failAuth = false;
    assert.equal((await submit(...valid)).status, 200);
    const [company] = state.rows;
    assert.equal(company.registration_number, "KD/2026/123");
    assert.equal(state.files.size, 4);
    const summary = JSON.parse(
      await state.files.get(company.id + "/application.json").text(),
    );
    assert.deepEqual(summary, {
      cvn: "",
      position: "President",
      emailVerified: true,
      phoneVerified: true,
      identity: "manual",
    });
    const download = (kind) =>
      GET(new Request("https://example.invalid"), {
        params: Promise.resolve({ id: state.reviewOrg.id, kind }),
      });
    state.reviewOrg = company;
    assert.equal((await download("certificate")).status, 403);
    state.actor = { userId: "owner" };
    state.audit = true;
    assert.equal((await download("memart")).status, 404);
    assert.equal((await download("../certificate")).status, 404);
    assert.equal((await download("application.json")).status, 404);
    assert.equal((await download("resolution")).status, 200);
    state.reviewOrg = { id: crypto.randomUUID(), registration_type: "cac_ltd" };
    state.files.set(
      state.reviewOrg.id + "/memart",
      new Blob(["memart"], { type: "application/pdf" }),
    );
    state.audit = false;
    assert.equal((await download("memart")).status, 503);
    state.audit = true;
    const response = await download("memart");
    assert.equal(response.status, 200);
    assert.match(response.headers.get("cache-control"), /no-store/);
    assert.match(response.headers.get("content-disposition"), /^attachment;/);
    assert.match(await response.text(), /memart/);
  } finally {
    delete globalThis.__cac;
  }
});

test("review eligibility needs a confirmed registration receipt for this account, plan and payment mode", async () => {
  const { registrationReceipts, readyForCheck, billingLabel, invoiceLabel } =
    await bundle('export * from "./lib/platform-billing"');
  const o = {
    id: "society",
    status: "pending",
    subscription_plan: "basic_monthly",
    subscription_status: "pending_payment",
  };
  const paid = {
    organization_id: o.id,
    target_plan: o.subscription_plan,
    mode: "live",
    status: "completed",
    purpose: "registration",
    provider_id: "123",
    paid_at: "2026-12-15T08:00:00Z",
  };
  const receipt = registrationReceipts([paid], "live")(o);
  assert.equal(readyForCheck(o, receipt), true);
  assert.equal(billingLabel(o, receipt), "Background check");
  for (const patch of [
    { provider_id: null },
    { paid_at: null },
    { status: "review_required" },
    { status: "pending" },
    { mode: "test", status: "test" },
    { target_plan: "premium_monthly" },
    { organization_id: "other" },
    { purpose: "renewal" },
  ]) {
    const missing = registrationReceipts([{ ...paid, ...patch }], "live")(o);
    assert.equal(readyForCheck(o, missing), false);
    assert.equal(billingLabel(o, missing), "Awaiting payment");
  }
  for (const status of ["active", "rejected", "paused", "suspended"])
    assert.equal(readyForCheck({ ...o, status }, receipt), false);
  const fixture = registrationReceipts(
    [{ ...paid, status: "test", mode: "test" }],
    "test",
  )(o);
  assert.equal(invoiceLabel(fixture), "Test payment");
  assert.equal(
    billingLabel(
      {
        ...o,
        status: "active",
        subscription_status: "active",
        subscription_end_date: "2026-01-01",
      },
      receipt,
      Date.parse("2026-02-01"),
    ),
    "Expired",
  );
});
test("retired manual subscription controls cannot write billing data", async () => {
  for (const action of ["activate", "upgrade", "deactivate"]) {
    const { POST } = await bundle(
      'export {POST} from "./app/api/super_admin/subscriptions/' +
        action +
        '/route"',
    );
    assert.equal((await POST()).status, 410);
  }
});

test("Legacy CAC digit limits apply separately from the optional RC and BN prefixes", async () => {
  const { cacNumber, cacTypes } = await bundle(
    'export * from "./lib/cac-registration";',
  );
  for (const type of Object.values(cacTypes)) {
    for (const digits of ["000001", "1234567"]) {
      for (const prefix of ["", type.prefix, type.prefix.toLowerCase() + "-"]) {
        assert.equal(cacNumber(type, prefix + digits), type.prefix + digits);
      }
    }
    for (const invalid of [
      "12345",
      "12345678",
      "0000000",
      "123.45",
      "123456x",
    ]) {
      assert.equal(cacNumber(type, invalid), null);
    }
  }
});

test("Nigerian registration only accepts local areas in their selected state or FCT", async () => {
  const { registrationProfile, states, areasFor, federalCapital } =
    await bundle(
      'export * from "./lib/cooperative-profile"; export * from "./lib/nigeria-locations";',
    );
  assert.equal(states.length, 37);
  assert.deepEqual(
    states.map((s) => areasFor(s).length),
    [
      17, 21, 31, 21, 20, 8, 23, 27, 18, 25, 13, 18, 16, 17, 6, 11, 27, 27, 23,
      44, 34, 21, 21, 16, 20, 13, 25, 20, 18, 30, 33, 17, 23, 23, 16, 17, 14,
    ],
  );
  assert.equal(states.flatMap(areasFor).length, 774);
  for (const state of states) {
    const areas = areasFor(state);
    assert.equal(areas.length, new Set(areas).size);
    for (const lga of areas) {
      assert.ok(lga.trim());
      assert.equal(
        registrationProfile({ ...registration, state, lga }).success,
        true,
      );
    }
  }
  assert.ok(areasFor(federalCapital).includes("Abuja Municipal (AMAC)"));
  assert.ok(areasFor("Kaduna").includes("Kaduna North"));
  assert.ok(areasFor("Lagos").includes("Ikeja"));
  for (const state of ["Kaduna", "Unknown", "__proto__", "constructor"]) {
    assert.equal(
      registrationProfile({ ...registration, state }).success,
      false,
    );
  }
  assert.equal(
    registrationProfile({
      ...registration,
      country: "Ghana",
      city: "Accra",
      state: "Greater Accra",
      lga: "Accra Metropolitan",
    }).success,
    true,
  );
});

test("State, NCSR, federal and union checks preserve legacy access and isolate trial payments", async () => {
  const {
    societyError,
    societyType,
    societyTypes,
    financeHold,
    nationalRegistry,
  } = await bundle('export * from "./lib/cac-registration"');
  assert.equal(societyType("toString"), null);
  for (const t of Object.keys(societyTypes)) {
    const x = {
      ...registration,
      registrationType: t,
      issuingAuthority:
        t === "coop_ncsr" ? nationalRegistry : "Registrar of Co-operatives",
    };
    assert.equal(societyError(x), null);
    assert.equal(societyError({ ...x, cvn: "CVN/25-480" }), null);
    for (const invalid of [
      { issuingAuthority: "CAC" },
      { issuingAuthority: "Corporate Affairs Commission" },
      { registrationNumber: "BN-123456" },
      { cvn: {} },
    ])
      assert.ok(societyError({ ...x, ...invalid }));
    const active = {
      registration_type: t,
      status: "active",
      approved_by: "system_auto_trial",
    };
    assert.ok(financeHold(active));
    assert.ok(!financeHold({ ...active, approved_by: "reviewer" }));
    assert.ok(!financeHold({ ...active, registration_type: "state" }));
  }
});

test("Prembly hosted test pins the workflow and does not send applicant data or accept a live credential", async (t) => {
  const { sandboxConfig, beginTest, testStatus } = await bundle(
    'export * from "./lib/prembly-sandbox"',
  );
  const config = {
    VERCEL_ENV: "preview",
    VERCEL_GIT_COMMIT_REF: "feat/cooperative-verification",
    PREMBLY_SANDBOX_SECRET_KEY: "test_sk_example",
    PREMBLY_SANDBOX_WORKFLOW_ID: "wf_example",
  };
  const previous = Object.fromEntries(
      Object.keys(config).map((k) => [k, process.env[k]]),
    ),
    prior = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = prior;
    for (const [k, v] of Object.entries(previous)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  });
  Object.assign(process.env, config);
  process.env.VERCEL_ENV = "production";
  assert.equal(sandboxConfig(), null);
  process.env.VERCEL_ENV = "preview";
  const c = sandboxConfig();
  const s = {
    attempt: "a",
    name: "Amina Example",
    email: "admin@example.invalid",
    date: "1990-02-01",
  };
  assert.ok(c);
  process.env.PREMBLY_SANDBOX_SECRET_KEY = "live_sk_example";
  assert.equal(sandboxConfig(), null);
  Object.assign(process.env, config);
  process.env.VERCEL_GIT_COMMIT_REF = "main";
  assert.equal(sandboxConfig(), null);
  Object.assign(process.env, config);
  const host =
    "https://prembly-compliance-workflow-sdk-git-25185905210.us-west1.run.app";
  const url = host + "/sample";
  let target = url;
  let status = { session_id: "ses_abc", status: "in_progress" };
  let lookups = 0;
  globalThis.fetch = async (uri, opts) => {
    assert.equal(opts.headers["X-API-Key"], c.key);
    assert.equal(opts.redirect, "error");
    if (opts.method === "POST") {
      assert.equal(
        uri,
        "https://api.prembly.com/api/v1/workflows/sessions/initiate/",
      );
      assert.deepEqual(JSON.parse(opts.body), {
        workflow_id: c.flow,
        first_name: "Test",
        last_name: "Applicant",
        email: "sandbox@example.com",
      });
      return Response.json(
        { status: true, data: { session_url: target, session_id: "ses_abc" } },
        { status: 201 },
      );
    }
    lookups++;
    assert.equal(
      uri,
      "https://api.prembly.com/api/v1/workflows/sessions/ses_abc/",
    );
    return Response.json({ status: true, data: status });
  };
  const start = await beginTest(c, s);
  assert.equal(start.url, url);
  for (const candidate of [
    host + ".example.org/",
    "https://another.run.app/",
    "javascript:alert(1)",
    url.replace("https:", "http:"),
  ]) {
    target = candidate;
    await assert.rejects(beginTest(c, s));
  }
  for (const change of [
    { attempt: "other" },
    { email: "b@example.com" },
    { name: "Other User" },
    { date: "2000-02-01" },
  ]) {
    assert.equal(
      await testStatus(c, { ...s, ...change }, start.receipt),
      "expired",
    );
  }
  assert.equal(
    await testStatus({ ...c, flow: "wf_alternate" }, s, start.receipt),
    "expired",
  );
  assert.equal(await testStatus(c, s, start.receipt + "x"), "expired");
  assert.equal(await testStatus(c, s, undefined), "expired");
  assert.equal(lookups, 0);
  assert.equal(await testStatus(c, s, start.receipt), "pending");
  status = { ...status, status: "completed", session_id: "ses_wrong" };
  assert.equal(await testStatus(c, s, start.receipt), "review");
  status.session_id = "ses_abc";
  status.process_status = "manual_review";
  assert.equal(await testStatus(c, s, start.receipt), "review");
  status.process_status = "completed";
  assert.equal(await testStatus(c, s, start.receipt), "completed");
  status.workflow_id = "other";
  assert.equal(await testStatus(c, s, start.receipt), "review");
  status = { status: "unknown", session_id: "ses_abc" };
  assert.equal(await testStatus(c, s, start.receipt), "review");
  globalThis.fetch = async () =>
    Response.json({ status: false }, { status: 403 });
  await assert.rejects(testStatus(c, s, start.receipt));
});

test("Administrative decisions require complete evidence and never extend a trial or activate a paid plan directly", async (t) => {
  const id = crypto.randomUUID(),
    state = (globalThis.__reviewFixture = {
      actor: null,
      org: {
        id,
        registration_type: "coop_state",
        approved_by: "system_auto_trial",
        status: "active",
        subscription_plan: "trial",
      },
      writes: [],
      calls: 0,
      files: ["certificate", "bylaws"],
      logged: true,
    });
  t.after(() => delete globalThis.__reviewFixture);
  const { reviewRegistration } = await bundle(
    'export {reviewRegistration} from "./lib/registration-review"',
    {
      "next/server": "export const NextResponse=Response",
      "@/lib/cooperative-account-setup":
        "export const ensureCooperativeAccount=async()=>{}",
      "@/lib/cooperative-registration-notifications":
        "export const sendRegistrationDecision=async()=>true",
      "@/lib/console/server":
        "const s=globalThis.__reviewFixture;export const platformActor=async()=>s.actor,recordAdminEvent=async()=>s.logged,requestMetadata=()=>({})",
      "@/lib/supabase/server": `const s=globalThis.__reviewFixture;export const createAdminClient=()=>({
 from(){let patch;const q={select:()=>q,eq:()=>q,update(v){patch=v;return q},async maybeSingle(){if(patch){s.writes.push(patch);Object.assign(s.org,patch)}return {data:s.org}}};return q},
 rpc:async()=>{s.calls++;return {error:{code:"P0001",message:"No payment"}}},
 storage:{from:()=>({download:async()=>({data:new Blob([JSON.stringify({position:"Chair",cvn:"",identity:"manual",emailVerified:true})])}),list:async()=>({data:s.files.map(name=>({name}))})})}
})`,
    },
  );
  const submit = (checks) =>
    reviewRegistration(
      new Request("https://example.invalid", {
        method: "POST",
        body: JSON.stringify({
          orgId: id,
          reviewNotes: "Checked with registrar",
          checks,
        }),
      }),
      true,
    );
  const all = { registry: true, bylaws: true, identity: true };
  assert.equal((await submit(all)).status, 403);
  state.actor = { userId: "reviewer" };
  assert.equal((await submit({ ...all, identity: false })).status, 400);
  assert.equal((await submit(all)).status, 409);
  state.files.push("resolution");
  state.logged = false;
  assert.equal((await submit(all)).status, 503);
  assert.equal(state.writes.length, 0);
  state.logged = true;
  assert.equal((await submit(all)).status, 200);
  assert.deepEqual(Object.keys(state.writes[0]).sort(), [
    "approved_at",
    "approved_by",
  ]);
  assert.equal(state.calls, 0);
  state.org = {
    ...state.org,
    status: "pending",
    approved_by: null,
    subscription_plan: "standard_annual",
  };
  assert.equal((await submit(all)).status, 409);
  assert.equal(state.calls, 1);
  assert.equal(state.writes.length, 1);
});

test("administrator OTP binds both contact channels and consumes provider confirmation", async (t) => {
  const prior = process.env.JWT_SECRET;
  process.env.JWT_SECRET = "test-only".repeat(6);
  globalThis.__contacts = { sms: 0 };
  t.after(() => {
    delete globalThis.__contacts;
    if (prior === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = prior;
  });
  const s = globalThis.__contacts;
  const api = await bundle('export * from "./lib/cooperative-email-code"', {
    "next/headers": "export const cookies=async()=>({})",
    "@/lib/auth-actions": "export const allowAuthRequest=async()=>true",
    "@/lib/email":
      "export const sendEmail=async ({code})=>{globalThis.__contacts.code=code;return {success:true}}",
    "@/lib/cooperative-registration-email":
      "export const registrationCodeEmail=code=>({code})",
    "@/lib/auth-cookie-options":
      "export const readAuthCookie=async()=>({value:globalThis.__contacts.value});export const clearAuthCookie=async()=>{};export const writeAuthCookie=async(_,name,value)=>{globalThis.__contacts.value=value}",
    "@/lib/sms":
      "export const sendRegistrationPin=async phone=>{globalThis.__contacts.sms++;return 'pin-'+phone};export const verifyOTP=async({pinId,pin})=>({verified:pinId==='pin-2348012345678'&&pin==='123456'})",
  });
  const email = "one@example.invalid",
    phone = "08012345678";
  assert.equal(await api.verifyRegistrationPhone(email, phone), "expired");
  await api.sendRegistrationCode(email);
  assert.equal(await api.verifyRegistrationPhone(email, phone), "expired");
  assert.equal(s.sms, 0);
  assert.equal(await api.verifyRegistrationCode(email, s.code), true);
  assert.equal(await api.verifyRegistrationPhone(email, phone), "sent");
  assert.equal(await api.verifyRegistrationPhone(email, phone), "limit");
  assert.equal(
    await api.verifyRegistrationPhone(email, phone, "123457"),
    "invalid",
  );
  assert.equal(
    await api.verifyRegistrationPhone(email, "08012345679", "123456"),
    "invalid",
  );
  assert.equal(await api.registrationPhoneVerified(email, phone), false);
  assert.equal(
    await api.verifyRegistrationPhone(email, "+2348012345678", "123456"),
    "verified",
  );
  assert.equal(await api.registrationPhoneVerified(email, phone), true);
  assert.equal(
    await api.registrationPhoneVerified(email, "08012345679"),
    false,
  );
  assert.equal(
    await api.registrationPhoneVerified("two@example.invalid", phone),
    false,
  );
  await api.sendRegistrationCode(email);
  assert.equal(await api.registrationPhoneVerified(email, phone), false);
});

test("member identity review uses trusted session scope and sandbox outcomes never issue approval", async (t) => {
  const prior = process.env.VERCEL_ENV;
  t.after(() => {
    if (prior === undefined) delete process.env.VERCEL_ENV;
    else process.env.VERCEL_ENV = prior;
    delete globalThis.__review;
  });
  const state = (globalThis.__review = {
    calls: [],
    member: { organizationId: "one", memberId: "id-a", status: "active" },
  });
  const { identityRoute } = await bundle(
    'export {identityRoute} from "./lib/loan-identity"',
    {
      "next/headers":
        "export const cookies=async()=>({get:()=>({value:'proof'})})",
      "@/lib/member-auth":
        "export const getMemberSession=async()=>globalThis.__review.member",
      "@/lib/staff-owner":
        "export const staffOwner=async()=>({organizationId:'one',userId:'owner'})",
      "@/lib/auth-actions": "export const allowAuthRequest=async()=>true",
      "@/lib/ninja-server.mjs":
        "export const ninjaClient=()=>process.env.VERCEL_ENV==='preview'?{sandbox:true}:null",
      "@/lib/supabase/server": `export function createAdminClient(){const q={select:()=>q,eq:()=>q,single:async()=>({data:{status:"active"}})};return {from:()=>q,rpc:async(name,args)=>{globalThis.__review.calls.push(args);return {error:null}}}}`,
    },
  );
  const call = (body, role = "member", origin = "https://coop.invalid") =>
    identityRoute(
      new Request("https://coop.invalid/api/" + role + "/loan-identity", {
        method: "POST",
        headers: { origin, "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
      role,
    );
  process.env.VERCEL_ENV = "preview";
  assert.equal(
    (await call({ action: "status", sandbox: true, consent: true })).status,
    409,
  );
  assert.equal((await call({ action: "start", consent: true })).status, 409);
  assert.equal((await call({ action: "request", consent: true })).status, 403);
  process.env.VERCEL_ENV = "production";
  const request = {
    action: "request",
    consent: true,
    member: "id-b",
    org: "two",
    session: "forged",
  };
  assert.equal(
    (await call(request, "member", "https://other.invalid")).status,
    403,
  );
  assert.equal((await call({ ...request, action: "verify" })).status, 400);
  assert.equal((await call({ ...request, consent: false })).status, 400);
  assert.equal(
    (await call({ action: "status", consent: true, sandbox: true })).status,
    409,
  );
  assert.equal(
    (await call({ action: "verify", review: crypto.randomUUID() }, "owner"))
      .status,
    403,
  );
  assert.equal(state.calls.length, 0);
  assert.equal((await call(request)).status, 200);
  assert.deepEqual(state.calls, [
    {
      p_actor: "id-a",
      p_org: "one",
      p_kind: "member",
      p_action: "request",
      p_review: null,
      p_session: null,
    },
  ]);
});

test("Ninja member route uses only the saved membership and provider outcome, including after a reload", async (t) => {
  const prior = process.env.VERCEL_ENV;
  process.env.VERCEL_ENV = "production";
  t.after(() => {
    delete globalThis.__ninja;
    if (prior === undefined) delete process.env.VERCEL_ENV;
    else process.env.VERCEL_ENV = prior;
  });
  const org = {
    subscription_plan: "basic_monthly",
    status: "approved",
    subscription_status: "active",
    subscription_end_date: "2099-10-01",
  };
  const member = {
    organizationId: "tenant",
    memberId: "member",
    status: "active",
  };
  const values = {
    first_name: "James",
    last_name: "Bond",
    date_of_birth: "1975-01-01",
  };
  const saved = {
    id: "internal",
    flow_id: "vf_test",
    state: "starting",
    started_at: new Date().toISOString(),
  };
  let requests = 0,
    result = "pending",
    finished;
  const trace = (globalThis.__ninja = {
    member,
    provider: {
      sandbox: false,
      flow: async () => {
        requests++;
        return "vf_test";
      },
      start: async (flow, ref, data) => {
        assert.deepEqual([flow, ref, data], ["vf_test", "internal", values]);
        return {
          id: "vs_test",
          url: "https://www.ninja.ng/kyc/?t=token",
          expires: new Date(Date.now() + 3600000).toISOString(),
        };
      },
      status: async (...args) => {
        assert.deepEqual(args, ["vs_test", "vf_test", "internal"]);
        return result;
      },
    },
    db: {
      from(table) {
        const filters = {};
        let patch;
        const q = {
          select: () => q,
          limit: () => q,
          order: () => q,
          update: (x) => {
            patch = x;
            return q;
          },
          eq: (k, v) => {
            filters[k] = v;
            return q;
          },
          maybeSingle: async () => {
            assert.equal(filters.organization_id, "tenant");
            assert.equal(filters.member_id, "member");
            return { data: table === "ninja_member_attempts" ? saved : null };
          },
          single: async () => {
            if (table === "organizations") {
              assert.equal(filters.id, "tenant");
              return { data: org };
            }
            assert.equal(table, "ninja_member_attempts");
            assert.deepEqual(filters, {
              organization_id: "tenant",
              member_id: "member",
              id: "internal",
              state: "starting",
            });
            assert.deepEqual(Object.keys(patch).sort(), [
              "expires_at",
              "session_id",
              "state",
            ]);
            Object.assign(saved, patch);
            return { data: { id: "internal" } };
          },
        };
        return q;
      },
      rpc: async (name, args) => {
        assert.equal(args.p_org, "tenant");
        assert.equal(args.p_member, "member");
        if (name === "ninja_member_start")
          return { data: { id: "internal", values } };
        assert.equal(name, "ninja_member_finish");
        finished = args;
        return { data: args.p_outcome };
      },
    },
  });
  const { identityRoute } = await bundle(
    'export {identityRoute} from "./lib/loan-identity"',
    {
      "@/lib/member-auth":
        "export const getMemberSession=async()=>globalThis.__ninja.member",
      "@/lib/staff-owner": "export const staffOwner=async()=>null",
      "@/lib/auth-actions": "export const allowAuthRequest=async()=>true",
      "@/lib/ninja-server.mjs":
        "export const ninjaClient=()=>globalThis.__ninja.provider",
      "@/lib/supabase/server":
        "export const createAdminClient=()=>globalThis.__ninja.db",
    },
  );
  const send = (action, consent = true) =>
    identityRoute(
      new Request("https://coop.invalid/api/member/loan-identity", {
        method: action ? "POST" : "GET",
        headers: {
          origin: "https://coop.invalid",
          "content-type": "application/json",
        },
        body: action
          ? JSON.stringify({
              action,
              consent,
              member: "fake",
              session: "fake",
              outcome: "verified",
              org: "other",
              values: { first_name: "fake" },
            })
          : undefined,
      }),
      "member",
    );
  assert.equal((await send("start")).status, 409);
  org.subscription_plan = "standard_annual";
  assert.equal((await send("start", false)).status, 400);
  assert.equal(requests, 0);
  assert.deepEqual(await (await send("start")).json(), {
    url: "https://www.ninja.ng/kyc/?t=token",
  });
  assert.equal(requests, 1);
  const info = await (await send()).json();
  assert.equal(info.checking, true);
  assert.equal(info.url, undefined);
  assert.equal(info.session_id, undefined);
  assert.deepEqual(await (await send("status")).json(), { outcome: "pending" });
  assert.equal(finished, undefined);
  result = "review";
  assert.deepEqual(await (await send("status")).json(), { outcome: "review" });
  assert.deepEqual(finished, {
    p_member: "member",
    p_org: "tenant",
    p_attempt: "internal",
    p_session: "vs_test",
    p_outcome: "review",
  });
});
