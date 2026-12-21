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
  registrationType: "state",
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
      "next/server": `export const after=()=>{};export const NextResponse={json:(data,init)=>Response.json(data,init)}`,
      "@/lib/auth-actions": `export const allowAuthRequest=async()=>true`,
      "@/lib/cooperative-email-code": `export const registrationEmailVerified=async()=>globalThis.__profileRegistration.verified!==false;export const clearRegistrationEmail=async()=>{}`,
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
    "@/lib/console/server": `export const cooperativeActor=async()=>({organizationId:'org-a'});export const platformActor=async()=>globalThis.__profileEdit.platform;export async function recordAdminEvent(){return true}`,
    "@/lib/supabase/server": `export function createAdminClient(){return {from(){const q={select:()=>q,eq:()=>q,maybeSingle:async()=>({data:{name:'Old name'},error:null}),update:data=>{globalThis.__profileEdit.writes.push(data);return q},then:resolve=>resolve({error:null})};return q}}}`,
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

test("CAC registration requires distinct private documents for the selected entity and rolls back failed uploads", async () => {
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
      "export const registrationEmailVerified=async()=>globalThis.__cac.state.verified;export const clearRegistrationEmail=async()=>{}",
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
    const bn = ["certificate"],
      ltd = [...bn, "statusReport", "memart"];
    assert.equal((await submit("cac_bn", "1234567", bn)).status, 403);
    assert.equal(state.bucket, null);
    state.verified = true;
    for (const args of [
      ["cac_bn", "BN12345", bn],
      ["cac_ltd", "RC12345678", ltd],
      ["cac", "RC123456"],
      ["cac_ltd", "RC123456"],
      ["cac_ltd", "BN123456", ltd],
      ["cac_bn", "RC123456", bn],
      ["cac_bn", "BN000000", bn],
      ["cac_bn", "BN1234567890123", bn],
      ["cac_bn", "BN1e4", bn],
      ["cac_ltd", "RC123456", bn],
      ["cac_ltd", "RC123456", ltd.slice(0, 2)],
      ["cac_bn", "123456", ltd],
      ["cac_bn", "123456", bn, { certificate: "not a PDF" }],
      ["cac_bn", "123456", bn, { certificate: new Uint8Array(4000001) }],
      ["cac_ltd", "123456", ltd, { memart: "%PDF-1.4\ncertificate\n%%EOF" }],
      ["cac_bn", "123456", ["certificate", "certificate"]],
    ])
      assert.equal((await submit(...args)).status, 400, args[0]);
    assert.equal(state.bucket, null);
    state.failKind = "statusReport";
    assert.equal((await submit("cac_ltd", "123456", ltd)).status, 503);
    assert.equal(state.files.size, 0);
    assert.equal(state.bucket.public, false);
    state.bucket.public = true;
    assert.equal((await submit("cac_bn", "123456", bn)).status, 503);
    assert.equal(state.authCalls, 0);
    state.bucket.public = false;
    state.failKind = null;
    state.failAuth = true;
    assert.equal((await submit("cac_bn", "123456", bn)).status, 409);
    assert.equal(state.files.size, 0);
    state.failAuth = false;
    assert.equal((await submit("cac_bn", "bn-001234", bn)).status, 200);
    assert.equal((await submit("cac_ltd", "1234567", ltd)).status, 200);
    const [business, company] = state.rows;
    assert.equal(business.registration_number, "BN001234");
    assert.equal(company.registration_number, "RC1234567");
    assert.equal(company.issuing_authority, "Corporate Affairs Commission");
    assert.equal(state.files.size, 4);
    assert.ok(state.files.has(company.id + "/memart"));
    const download = (kind) =>
      GET(new Request("https://example.invalid"), {
        params: Promise.resolve({ id: state.reviewOrg.id, kind }),
      });
    state.reviewOrg = business;
    assert.equal((await download("certificate")).status, 403);
    state.actor = { userId: "owner" };
    state.audit = true;
    assert.equal((await download("memart")).status, 404);
    assert.equal((await download("../certificate")).status, 404);
    state.reviewOrg = company;
    state.audit = false;
    assert.equal((await download("certificate")).status, 503);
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

test("CAC digit limits apply separately from the optional RC and BN prefixes", async () => {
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
