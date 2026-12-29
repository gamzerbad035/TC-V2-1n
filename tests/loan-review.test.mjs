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
    external: ["react", "react-dom/server", "react/jsx-runtime", "sharp"],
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

test("loan decisions audit native owners once, isolate tenants, preserve money and roll back failed history writes", async () => {
  const db = new PGlite();
  try {
    await db.exec(readFileSync(root + "tests/fixtures/schema.sql", "utf8"));
    await db.exec(readFileSync(root + "tests/fixtures/triggers.sql", "utf8"));
    for (const name of readdirSync(root + "supabase/migrations").sort())
      await db.exec(readFileSync(root + "supabase/migrations/" + name, "utf8"));
    const org = "10000000-0000-4000-8000-000000000001",
      other = "10000000-0000-4000-8000-000000000002",
      owner = "20000000-0000-4000-8000-000000000001",
      outsider = "20000000-0000-4000-8000-000000000002",
      member = "30000000-0000-4000-8000-000000000001";
    const ids = [
      "40000000-0000-4000-8000-000000000001",
      "40000000-0000-4000-8000-000000000002",
      "40000000-0000-4000-8000-000000000003",
    ];
    await db.exec(`insert into auth.users(id,email) values('${owner}','owner@example.invalid'),('${outsider}','other@example.invalid');
   insert into organizations(id,name,email,slug,cooperative_id,status,subscription_plan,subscription_status,subscription_end_date) values('${org}','A','a@example.invalid','a','COOP-A','active','standard_monthly','active','2099-01-01'),('${other}','B','b@example.invalid','b','COOP-B','active','premium_monthly','active','2099-01-01');
   insert into organization_admins(organization_id,user_id,email,full_name,status) values('${org}','${owner}','owner@example.invalid','Owner A','active'),('${other}','${outsider}','other@example.invalid','Owner B','active');
   insert into members(id,organization_id,member_id,email,full_name,status,email_verified) values('${member}','${org}','MEM-A','member@example.invalid','Member A','active',true);
   insert into member_wallets(member_id,organization_id,balance) values('${member}','${org}',300000);
   insert into cooperative_wallets(organization_id,balance) values('${org}',1000000);`);
    const insertLoan = (id) =>
      db.query(
        `insert into loans(id,organization_id,member_id,loan_amount,interest_rate,duration_months,total_amount,monthly_payment,balance,status,application_date) values($1,$2,$3,100000,12,12,112000,9333.33,112000,'pending',now())`,
        [id, org, member],
      );
    await insertLoan(ids[0]);
    const decide = (loan, actor, action, notes = "Test owner review") =>
      db.query("select decide_cooperative_loan($1,$2,$3,$4,$5) result", [
        org,
        loan,
        actor,
        action,
        notes,
      ]);
    await assert.rejects(
      decide(ids[0], outsider, "approve"),
      /owner review required/,
    );
    assert.equal(
      (await decide(ids[0], owner, "approve")).rows[0].result.status,
      "approved",
    );
    assert.equal(
      (await decide(ids[0], owner, "approve")).rows[0].result.replayed,
      true,
    );
    const history = (
      await db.query("select * from loan_status_history where loan_id=$1", [
        ids[0],
      ])
    ).rows;
    assert.equal(history.length, 1);
    assert.equal(history[0].changed_by, null);
    assert.equal(history[0].metadata.actor_user_id, owner);
    assert.equal(history[0].changed_by_name, "Owner A");
    await assert.rejects(
      decide(ids[0], owner, "reject", "Changed mind"),
      /Only pending/,
    );
    await insertLoan(ids[1]);
    await assert.rejects(
      decide(ids[1], owner, "reject", " "),
      /reason for rejection/,
    );
    assert.equal(
      (await decide(ids[1], owner, "reject", "Income evidence required"))
        .rows[0].result.status,
      "rejected",
    );
    assert.equal(
      (
        await db.query("select rejection_reason from loans where id=$1", [
          ids[1],
        ])
      ).rows[0].rejection_reason,
      "Income evidence required",
    );
    await insertLoan(ids[2]);
    await db.exec(
      `alter table loan_status_history add constraint fail_test_audit check(notes is distinct from 'forced-audit-failure')`,
    );
    await assert.rejects(
      decide(ids[2], owner, "approve", "forced-audit-failure"),
      /fail_test_audit/,
    );
    assert.equal(
      (await db.query("select status from loans where id=$1", [ids[2]])).rows[0]
        .status,
      "pending",
    );
    assert.equal(
      (
        await db.query(
          "select count(*)::int n from loan_status_history where loan_id=$1",
          [ids[2]],
        )
      ).rows[0].n,
      0,
    );
    assert.equal(
      Number(
        (await db.query("select balance from member_wallets")).rows[0].balance,
      ),
      300000,
    );
    assert.equal(
      Number(
        (await db.query("select balance from cooperative_wallets")).rows[0]
          .balance,
      ),
      1000000,
    );
    assert.equal(
      (await db.query("select count(*)::int n from transactions")).rows[0].n,
      0,
    );
    await db.query(
      "update organization_admins set status='inactive' where user_id=$1",
      [owner],
    );
    await assert.rejects(
      decide(ids[0], owner, "approve"),
      /owner review required/,
    );
    assert.equal(
      (
        await db.query(
          "select has_function_privilege('authenticated','public.decide_cooperative_loan(uuid,uuid,uuid,text,text)','EXECUTE') allowed",
        )
      ).rows[0].allowed,
      false,
    );
  } finally {
    await db.close();
  }
});

test("annual interest and zero-interest quotes reconcile to exact repayment schedules, including month-end dates", async () => {
  const {
    annualFlatLoanQuote: q,
    flatLoanInstallments: s,
    loanInstallmentDate: date,
  } = await bundle("export * from './lib/loan-quote'");
  assert.deepEqual(q(100000, 12, 6), {
    principal: 100000,
    annualRate: 12,
    months: 6,
    totalInterest: 6000,
    totalAmount: 106000,
    monthlyPayment: 17666.67,
  });
  assert.equal(q(100000, 0, 12).totalAmount, 100000);
  assert.equal(q(100000, 5.25, 6).totalInterest, 2625);
  for (const args of [
    [0, 5, 12],
    [100, -1, 12],
    [100, 101, 12],
    [100, 5, 0],
    [100, 5, 1.5],
    [1.001, 5, 12],
    [NaN, 5, 12],
  ])
    assert.throws(() => q(...args));
  for (const [principal, rate, months] of [
    [100000, 12, 6],
    [100000, 0, 3],
    [0.01, 0, 600],
    [1, 5, 120],
    [12345.67, 7.35, 19],
  ]) {
    const quote = q(principal, rate, months),
      items = s(principal, quote.totalAmount, months);
    assert.equal(items.length, months);
    assert.equal(items.at(-1).balance, 0);
    assert.equal(
      items.reduce((n, r) => n + Math.round(r.totalAmount * 100), 0),
      Math.round(quote.totalAmount * 100),
    );
    assert.equal(
      items.reduce((n, r) => n + Math.round(r.principalAmount * 100), 0),
      Math.round(principal * 100),
    );
    assert.ok(
      items.every(
        (r) =>
          r.principalAmount >= 0 && r.interestAmount >= 0 && r.balance >= 0,
      ),
    );
  }
  assert.equal(date("2028-01-31T10:00:00Z", 1), "2028-02-29");
  assert.equal(date("2028-01-31T10:00:00Z", 2), "2028-03-31");
  assert.equal(date("2027-01-31T10:00:00Z", 1), "2027-02-28");
});

test("cooperative product edits persist annual rates and interest-free loans within the owner's tenant", async () => {
  const state = {
    writes: [],
    filters: [],
    actor: { userId: "owner-a", organizationId: "org-a",
      organization: {status:"active", subscription_status:"active",
        subscription_plan:"basic_annual", subscription_end_date:"2099-01-01"}
    },
  };
  globalThis.__loanProduct = state;
  const mocks = {
    "next/server": `export const NextResponse={json:(b,o)=>Response.json(b,o)}`,
    "@/lib/staff-owner": `export async function staffOwner(){return globalThis.__loanProduct.actor}`,
    "@/lib/console/server": `export async function recordAdminEvent(){}`,
    "@/lib/supabase/server": `export function createAdminClient(){return {from(table){const s=globalThis.__loanProduct;let payload;const q={insert:v=>{payload=v;s.writes.push([table,v]);return q},update:v=>{payload=v;s.writes.push([table,v]);return q},select:()=>q,eq:(k,v)=>{s.filters.push([table,k,v]);return q},single:async()=>({data:{id:'product-a',...payload},error:null}),maybeSingle:async()=>({data:{id:'product-a',...payload},error:null})};return q}}}`,
  };
  const { POST } = await bundle(
    "export {POST} from './app/api/cooperative/loan-types/route'",
    mocks,
  );
  const { PUT } = await bundle(
    "export {PUT} from './app/api/cooperative/loan-types/[id]/route'",
    mocks,
  );
  const body = {
    name: "Business support",
    images: ["/api/upload?photo=old"],
    interest_rate: 12,
    interest_type: "flat",
    min_amount: 1000,
    max_amount: 100000,
    min_duration_months: 1,
    max_duration_months: 12,
    requires_guarantor: false,
    num_guarantors_required: 2,
    organization_id: "other-org",
  };
  const req = (data) =>
    new Request("http://localhost/api/cooperative/loan-types", {
      method: "POST",
      body: JSON.stringify(data),
    });
  assert.equal((await POST(req(body))).status, 403);
  assert.equal(state.writes.length, 0);
  state.actor.organization.subscription_plan = "premium_annual";
  assert.equal((await POST(req(body))).status, 200);
  assert.equal(state.writes[0][1].organization_id, "org-a");
  assert.equal(state.writes[0][1].num_guarantors_required, 0);
  assert.equal("images" in state.writes[0][1], false);
  assert.equal(
    (
      await PUT(req({ ...body, interest_rate: 0, interest_type: "fixed" }), {
        params: Promise.resolve({ id: "product-a" }),
      })
    ).status,
    200,
  );
  assert.equal(state.writes.at(-1)[1].interest_rate, 0);
  assert.equal(state.writes.at(-1)[1].interest_type, "flat");
  assert.ok(
    state.filters.some(
      ([table, k, v]) =>
        table === "loan_types" && k === "organization_id" && v === "org-a",
    ),
  );
  assert.equal((await POST(req({ ...body, interest_rate: 101 }))).status, 400);
  assert.equal(
    (await POST(req({ ...body, interest_type: "compound" }))).status,
    400,
  );
  assert.ok(
    state.writes.every(
      ([table, payload]) => table === "loan_types" && !("images" in payload),
    ),
  );
  state.actor = null;
  assert.equal((await POST(req(body))).status, 403);
});

test("canonical and legacy approval routes share owner checks and only acknowledge confirmed decisions", async () => {
  const s = {
    actor: {
      organizationId: "org-a",
      userId: "native-owner",
      organization: {
        subscription_status: "active",
        subscription_end_date: "2099-01-01",
      },
    },
    calls: [],
    error: null,
    replayed: false,
    audits: 0,
  };
  globalThis.__loanRoute = s;
  const mocks = {
    "next/server": `export const NextResponse={json:(b,o)=>Response.json(b,o)}`,
    "@/lib/staff-owner": `export const staffOwner=async()=>globalThis.__loanRoute.actor`,
    "@/lib/console/server": `export async function recordAdminEvent(){globalThis.__loanRoute.audits++}`,
    "@/lib/supabase/server": `export function createAdminClient(){return {rpc:async(name,args)=>{const s=globalThis.__loanRoute;s.calls.push(args);return {data:s.error?null:{status:'approved',success:true,replayed:s.replayed},error:s.error}}}}`,
  };
  const { POST } = await bundle(
    "export {POST} from './app/api/cooperative/loans/review/route'",
    mocks,
  );
  const req = () =>
    new Request("http://localhost/api/cooperative/loans/review", {
      method: "POST",
      body: JSON.stringify({
        loanId: "loan-a",
        action: "approve",
        notes: "Owner assessment",
        organizationId: "forged",
        actor: "forged",
      }),
    });
  assert.equal((await POST(req())).status, 200);
  assert.equal(s.calls[0].p_actor, "native-owner");
  assert.equal(s.calls[0].p_org, "org-a");
  s.replayed = true;
  assert.equal((await POST(req())).status, 200);
  assert.equal(s.audits, 1);
  s.error = { code: "42P01", message: "internal private table name" };
  const failed = await POST(req());
  assert.equal(failed.status, 503);
  assert.doesNotMatch(JSON.stringify(await failed.json()), /private table/);
  s.actor = null;
  assert.equal((await POST(req())).status, 403);
});

test("approval summary displays the recorded repayment terms without repricing an existing application", async () => {
  const { LoanReviewTerms } = await bundle(
    "export * from './components/cooperative/loan-review-terms'",
  );
  const html = renderToStaticMarkup(
    React.createElement(LoanReviewTerms, {
      loan: {
        loan_amount: 100000,
        interest_rate: 12,
        duration_months: 12,
        total_amount: 110000,
        monthly_payment: 9166.67,
      },
    }),
  );
  assert.match(html, /110,000\.00/);
  assert.match(html, /9,166\.67/);
  assert.doesNotMatch(html, /112,000\.00/);
  assert.match(html, /future applications/);
});

test("flat and monthly reducing quotes reconcile principal, annual interest and a non-interest-bearing fee to the kobo", async () => {
  const { productQuote } = await bundle("export * from './lib/loan-quote'");
  const quote = productQuote(
    100000,
    { interest_type: "flat", interest_rate: 2.2, processing_fee_percent: 1 },
    12,
  );
  assert.deepEqual(
    [quote.totalInterest, quote.feeAmount, quote.totalAmount],
    [2200, 1000, 103200],
  );
  const amortized = productQuote(
    100000,
    { interest_type: "reducing", interest_rate: 12, processing_fee_percent: 1 },
    12,
  );
  assert.equal(amortized.schedule[0].interestAmount, 1000);
  assert.equal(amortized.schedule[1].interestAmount, 921.15);
  assert.equal(
    amortized.totalInterest,
    productQuote(100000, { interest_type: "reducing", interest_rate: 12 }, 12)
      .totalInterest,
  );
  const cents = (n) => Math.round(n * 100);
  for (const method of ["reducing", "flat"])
    for (const rate of [0, 2.2, 12, 27.46])
      for (const months of [1, 3, 7, 12, 47, 120]) {
        const q = productQuote(
          98001.91,
          {
            interest_type: method,
            interest_rate: rate,
            processing_fee_percent: 2.2,
          },
          months,
        );
        let balance = cents(q.totalAmount);
        for (const row of q.schedule) {
          assert.equal(
            cents(row.totalAmount),
            cents(row.principalAmount) +
              cents(row.interestAmount) +
              cents(row.feeAmount),
          );
          balance -= cents(row.totalAmount);
          assert.equal(cents(row.balance), balance);
          assert.ok(
            row.interestAmount >= 0 &&
              row.principalAmount >= 0 &&
              row.feeAmount >= 0,
          );
        }
        for (const [k, v] of [
          ["principalAmount", q.principal],
          ["feeAmount", q.feeAmount],
          ["interestAmount", q.totalInterest],
        ])
          assert.equal(
            q.schedule.reduce((s, r) => s + cents(r[k]), 0),
            cents(v),
          );
        assert.equal(balance, 0);
      }
  assert.throws(() =>
    productQuote(1000, { interest_type: "compound", interest_rate: 10 }, 12),
  );
  assert.throws(() =>
    productQuote(1000, { interest_rate: 10, processing_fee_percent: -1 }, 12),
  );
});

test("product photo uploads require ownership, re-encode real images and scope reads to the signed-in cooperative", async () => {
  const s = { owner: null, member: null };
  globalThis.__photoTest = s;
  const { GET, POST, cooperativeServiceInput } = await bundle(
    "export {GET,POST} from './app/api/upload/route';export {cooperativeServiceInput} from './lib/cooperative-service-input'",
    {
      "@/lib/staff-owner":
        "export const staffOwner=async()=>globalThis.__photoTest.owner",
      "@/lib/member-auth":
        "export const getMemberSession=async()=>globalThis.__photoTest.member",
      "@/lib/auth-actions": "export const allowAuthRequest=async()=>true",
      "@/lib/supabase/server": `export const createAdminClient=()=>({from(){const s=globalThis.__photoTest;const q={insert(data){s.saved={...data,id:crypto.randomUUID()};return q},select:()=>q,single:()=>({data:s.saved}),eq(k,v){s[k]=v;return q},maybeSingle:()=>({data:s.organization_id===s.saved.organization_id&&s.id===s.saved.id?s.saved:null})};return q}})`,
    },
  );
  const upload = (data) => {
    const body = new FormData();
    body.set("file", new Blob([data], { type: "image/png" }), "x.png");
    return POST(
      new Request("https://example.org/api/upload", { method: "POST", body }),
    );
  };
  try {
    assert.equal((await upload("abc")).status, 403);
    s.owner = { organizationId: "A" };
    assert.equal((await upload("not an image")).status, 400);
    const r = await upload(readFileSync("public/coovantaos-mark.png"));
    assert.equal(r.status, 200);
    const { url } = await r.json();
    const photos = [url, "/api/upload?photo=" + crypto.randomUUID()];
    assert.deepEqual(cooperativeServiceInput({ images: photos }), {
      images: photos,
      image_url: url,
    });
    assert.throws(() =>
      cooperativeServiceInput({ images: [url, "javascript:bad"] }),
    );
    const read = () => GET(new Request("https://example.org" + url));
    s.owner = null;
    s.member = { organizationId: "B" };
    assert.equal((await read()).status, 404);
    s.member = { organizationId: "A" };
    const photo = await read();
    assert.equal(photo.status, 200);
    assert.equal(
      Buffer.from(await photo.arrayBuffer())
        .subarray(8, 12)
        .toString(),
      "WEBP",
    );
  } finally {
    delete globalThis.__photoTest;
  }
});

test("only the lending workspace serves loan setup, with no upload or gallery in the application", async () => {
  const read = (path) => readFileSync(root + path, "utf8");
  const legacy = await bundle(
    "export {default} from './app/auth/cooperative/loan-types/page'",
    {
      "next/navigation":
        "export function redirect(path) { throw new Error(path) }",
    },
  );
  assert.throws(() => legacy.default(), { message: "/loans" });
  const nav = read("components/cooperative/cooperative-nav.tsx");
  assert.match(nav, /path: "\/loans"/);
  assert.doesNotMatch(nav, /\/loan-types|products & services/i);
  const desk = read("components/loans/loan-desk.tsx");
  assert.match(desk, /\/loans\?view=rules/);
  for (const file of [
    "components/loans/lending-rules.tsx",
    "components/loans/loan-desk.tsx",
    "components/member/multi-step-loan-application.tsx",
    "app/member/loans/page.tsx",
  ]) {
    assert.doesNotMatch(
      read(file),
      /productgallery|loan products|other services|type="file"|\/api\/upload|\.images\b|product photos/i,
      file,
    );
  }
  assert.doesNotMatch(
    read("app/member/services/page.tsx"),
    /loanTypes|loan-products|loan\.images/,
  );
  assert.doesNotMatch(
    read("components/cooperative/member-services-manager.tsx"),
    /loan-types|loanForm|loanImages/,
  );
  assert.doesNotMatch(
    read("components/cooperative/applications-manager.tsx"),
    /loans\/review/,
  );
});

test("member loan terms require active rules from the signed cooperative and exclude legacy photo fields", async () => {
  const calls = [];
  globalThis.__memberRules = calls;
  globalThis.__loanPlan = "basic_monthly";
  try {
    const { GET } = await bundle(
      "export {GET} from './app/api/member/loan-types/route'",
      {
        "next/server":
          "export const NextResponse={json:(b,o)=>Response.json(b,o)}",
        "@/lib/member-auth":
          "export async function getMemberSession(){return {organizationId:'org-a'}}",
        "@/lib/supabase/server": `export function createAdminClient(){
        return {from(table) {
          if(table==="organizations"){
           const plan={select:()=>plan,eq:(k,id)=>{if(id!=="org-a")throw Error();return plan},single:async()=>({data:{status:"active",subscription_plan:globalThis.__loanPlan,subscription_status:"active",subscription_end_date:"2099-01-01"}})}
           return plan
          }
          const q = {
            select(fields) {globalThis.__memberRules.push([table,fields]);return q},
            eq(k,v) {globalThis.__memberRules.push([k,v]);return q},
            async order() {return {data:[],error:null}}
          }; return q
        }}
      }`,
      },
    );
    assert.equal((await (await GET()).json()).planLimited, true);
    assert.equal(calls.length, 0);
    globalThis.__loanPlan = "standard_annual";
    const response = await GET();
    assert.equal(response.status, 200);
    assert.deepEqual((await response.json()).loanTypes, []);
    assert.equal(calls[0][0], "loan_types");
    assert.doesNotMatch(calls[0][1], /\*|image|photo/);
    assert.deepEqual(calls.slice(1), [
      ["organization_id", "org-a"],
      ["status", "active"],
    ]);
  } finally {
    delete globalThis.__loanPlan;
    delete globalThis.__memberRules;
  }
});
