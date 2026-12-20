import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import bcrypt from "bcryptjs";
import { readFileSync, writeFileSync, unlinkSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { PGlite } from "@electric-sql/pglite";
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
      js: 'import {createRequire} from "node:module";const require=createRequire(import.meta.url);',
    },
    tsconfig: root + "tsconfig.json",
    plugins: [
      {
        name: "mock",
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
    root + "node_modules/.notification-test-" + crypto.randomUUID() + ".mjs";
  writeFileSync(file, r.outputFiles[0].text);
  try {
    return await import(pathToFileURL(file).href);
  } finally {
    unlinkSync(file);
  }
}
const org = crypto.randomUUID(),
  member = crypto.randomUUID(),
  id = crypto.randomUUID(),
  password = "Member!Password123";
const session = { memberId: member, organizationId: org, authVersion: 3 };
const json = {
  "next/server": `export const NextResponse={json:(body,init)=>Response.json(body,init)}`,
};
function passwordDB() {
  return {
    from(table) {
      const q = {
        select() {
          return q;
        },
        eq(k, v) {
          globalThis.__pw.filters.push([k, v]);
          return q;
        },
        async maybeSingle() {
          return {
            data: globalThis.__pw.row,
            error: globalThis.__pw.down ? { code: "outage" } : null,
          };
        },
      };
      return q;
    },
    async rpc(name, args) {
      globalThis.__pw.calls.push({ name, args });
      return { data: { success: true }, error: null };
    },
  };
}
const passwordMocks = {
  ...json,
  "@/lib/supabase/server": `export function createAdminClient(){return globalThis.__pw.db}`,
  "@/lib/auth-actions": `export async function allowAuthRequest(key,limit){globalThis.__pw.rateKeys.push(key);return !globalThis.__pw.limited}`,
  "@/lib/member-auth": `export async function getMemberSession(){return globalThis.__pw.session}`,
  "@/lib/activity-sms": `export async function sendActivitySMS(){}`,
  "@/lib/cooperative-wallet": `export async function walletMode(){return 'live'}`,
};
async function passwordState() {
  globalThis.__pw = {
    row: {
      password_hash: await bcrypt.hash(password, 4),
      status: "active",
      auth_version: 3,
      email_verified: true,
      password_changed: true,
    },
    filters: [],
    rateKeys: [],
    calls: [],
    session,
    limited: false,
    down: false,
  };
  globalThis.__pw.db = passwordDB();
  return globalThis.__pw;
}
const req = (body, headers = {}) =>
  new Request("https://trustcoop.example/api", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
test("fresh member password confirmation rejects wrong, missing, stale, cross-tenant, locked and unavailable accounts; rate limiting fails closed", async () => {
  const s = await passwordState();
  const { confirmMemberActionPassword: check } = await bundle(
    `export * from './lib/member-action-password'`,
    passwordMocks,
  );
  assert.equal((await check(session, "")).status, 403);
  assert.equal((await check(session, "wrong")).status, 403);
  assert.equal(await check(session, password), null);
  assert.ok(s.filters.some(([k, v]) => k === "organization_id" && v === org));
  assert.ok(s.filters.some(([k, v]) => k === "id" && v === member));
  for (const patch of [
    { status: "suspended" },
    { auth_version: 4 },
    { email_verified: false },
    { password_changed: false },
    { locked_until: "2099-01-01" },
  ]) {
    const previous = { ...s.row };
    Object.assign(s.row, patch);
    assert.ok((await check(session, password)).status >= 400);
    s.row = previous;
  }
  s.limited = true;
  assert.equal((await check(session, password)).status, 429);
  s.limited = false;
  s.down = true;
  assert.equal((await check(session, password)).status, 503);
  s.down = false;
  s.row = null;
  assert.equal((await check(session, password)).status, 401);
});
test("all financial action routes require the current password before calling any financial RPC, including aliases", async () => {
  const key = crypto.randomUUID();
  const cases = [
    [
      "savings/[id]/deposit",
      { amount: 10 },
      { params: Promise.resolve({ id }) },
    ],
    [
      "savings/[id]/withdraw",
      { amount: 10 },
      { params: Promise.resolve({ id }) },
    ],
    [
      "savings-plans/[planId]/deposit",
      { amount: 10 },
      { params: Promise.resolve({ planId: id }) },
    ],
    [
      "savings-plans/[planId]/withdraw",
      { amount: 10 },
      { params: Promise.resolve({ planId: id }) },
    ],
    [
      "savings-contributions",
      { amount: 10, program_id: id, enrollment_id: id },
    ],
    ["savings-programs", { programId: id, contributionAmount: 10 }],
    ["savings-enrollments", { program_id: id, enrolled_amount: 10 }],
    [
      "programme-withdrawals",
      {
        enrollmentId: id,
        requestId: key,
        amount: 10,
        reason: "Release savings",
      },
    ],
    [
      "withdrawal-requests",
      { savings_plan_id: id, amount: 10, reason: "Release savings" },
    ],
    [
      "savings-schedules",
      {
        kind: "goal",
        target: id,
        amount: 10,
        frequency: "monthly",
        start: "2099-01-01",
        consent: true,
      },
    ],
    ["loan/repay", { loanId: id, requestId: key, amount: 10 }],
    ["loans/repay", { loanId: id, requestId: key, amount: 10 }],
  ];
  for (const [path, body, params] of cases) {
    const s = await passwordState();
    const { POST } = await bundle(
      `export {POST} from './app/api/member/${path}/route'`,
      passwordMocks,
    );
    for (const value of [undefined, "incorrect"]) {
      const response = await POST(
        req({ ...body, password: value }, { "idempotency-key": key }),
        params,
      );
      assert.equal(response.status, 403, path);
      assert.equal(s.calls.length, 0, path + " blocked before RPC");
    }
    const response = await POST(
      req(
        { ...body, password, member_id: member, organization_id: org },
        { "idempotency-key": key },
      ),
      params,
    );
    assert.equal(response.status, 200, path);
    assert.equal(s.calls.length, 1, path);
    assert.ok(
      Object.values(s.calls[0].args).every((v) => v !== password),
      path + " password excluded from RPC/ledger",
    );
  }
});
function emailDB() {
  return {
    from(table) {
      let values,
        filters = [];
      const q = {
        select() {
          return q;
        },
        eq(k, v) {
          filters.push([k, v]);
          return q;
        },
        insert(v) {
          values = v;
          return q;
        },
        update(v) {
          values = v;
          return q;
        },
        async single() {
          return {
            data: {
              name: "Example Coop",
              status: "active",
              email: "coop@example.invalid",
              email_alerts_enabled: globalThis.__mail.enabled,
            },
            error: null,
          };
        },
        async maybeSingle() {
          const s = globalThis.__mail;
          if (table === "organization_admins")
            return {
              data:
                filters.some(
                  ([k, v]) => k === "organization_id" && v === org,
                ) &&
                filters.some(([k, v]) => k === "is_primary" && v === true) &&
                filters.some(([k, v]) => k === "status" && v === "active")
                  ? { user_id: "owner", email: "owner@example.invalid" }
                  : null,
            };
          if (
            table === "withdrawal_requests" ||
            table === "savings_contribution_requests"
          ) {
            return {
              data:
                filters.some(
                  ([k, v]) => k === "organization_id" && v === org,
                ) && filters.some(([k, v]) => k === "id" && v === "req")
                  ? {
                      member_id: member,
                      amount: 150,
                      financial_mode: "live",
                      request_type: s.kind,
                    }
                  : null,
            };
          }
          if (table === "members")
            return {
              data:
                filters.some(
                  ([k, v]) => k === "organization_id" && v === org,
                ) && filters.some(([k, v]) => k === "id" && v === member)
                  ? {
                      email: "member@example.invalid",
                      status: s.status ?? "active",
                      email_verified: s.verified ?? true,
                    }
                  : null,
            };
          if (table === "notification_email_deliveries") {
            if (s.claims.has(values.event_key))
              return { error: { code: "23505" } };
            s.claims.add(values.event_key);
            s.claimRows.push(values);
            return { data: { event_key: values.event_key } };
          }
          return { data: null };
        },
        then(resolve) {
          if (table === "notification_email_deliveries")
            globalThis.__mail.updates.push(values);
          resolve({ error: null });
        },
      };
      return q;
    },
  };
}
const emailMocks = {
  "@/lib/supabase/server": `export function createAdminClient(){return globalThis.__mail.db}`,
  "@/lib/email": `export async function sendEmail(input){globalThis.__mail.sent.push(input);return {success:!globalThis.__mail.fail,messageId:'provider-id'}}`,
  "@/lib/sms": `export async function sendSMS(){throw Error('SMS must not be used')}`,
};
function emailState() {
  const s = (globalThis.__mail = {
    enabled: true,
    claims: new Set(),
    claimRows: [],
    sent: [],
    updates: [],
    fail: false,
  });
  s.db = emailDB();
  return s;
}
test("personal activity reaches only the verified member and respects tenant ownership, deduplicates deliveries and records provider acceptance/failure", async () => {
  const s = emailState();
  const { sendActivitySMS: send } = await bundle(
    `export * from './lib/activity-sms'`,
    emailMocks,
  );
  const action = {
    org,
    member,
    event: "savings.deposit",
    reference: "SAVINGS-123",
    amount: 100,
  };
  await send(action);
  await send(action);
  assert.equal(s.sent.length, 1);
  assert.equal(s.sent[0].to, "member@example.invalid");
  assert.equal(s.claimRows[0].member_id, member);
  assert.match(s.claimRows[0].inbox_message, /SAVINGS-123/);
  assert.match(s.sent[0].text, /100\.00/);
  assert.equal(s.updates[0].provider_message_id, "provider-id");
  await send({
    ...action,
    org: crypto.randomUUID(),
    reference: "cross-tenant",
  });
  assert.equal(s.sent.length, 1);
  s.enabled = false;
  await send({ ...action, reference: "disabled" });
  assert.equal(s.sent.length, 2);
  s.enabled = true;
  s.fail = true;
  await send({ ...action, reference: "failed" });
  assert.equal(s.updates.at(-1).status, "failed");
  await send({ ...action, reference: "failed" });
  assert.equal(s.sent.length, 3);
  const { notificationEmail } = await bundle(
    `export {notificationEmail} from './lib/notification-email'`,
    emailMocks,
  );
  const content = notificationEmail("<script>", ["<img src=x>"]);
  assert.doesNotMatch(content.html, /<script>|<img src=x>/);
  assert.match(content.html, /&lt;script&gt;/);
});
test("personal receipts have no admin fallback and staff only receive actionable requests and cooperative wallet events", async () => {
  const s = emailState();
  const { sendActivityNotification: send } = await bundle(
    `export * from './lib/activity-sms'`,
    emailMocks,
  );
  const action = { org, member, event: "wallet.deposit", reference: "ref" };
  for (const verified of [false, true]) {
    s.verified = verified;
    s.status = verified ? "inactive" : "active";
    await send(action);
  }
  s.status = "active";
  await send({ ...action, member: crypto.randomUUID() });
  await send({ ...action, member: null, event: "savings.deposit" });
  await send({ ...action, event: "savings.programme_created" });
  assert.equal(s.sent.length, 0);
  for (const event of [
    "wallet.deposit",
    "savings.contributed",
    "loan.repaid",
    "wallet.transfer",
    "savings.release_approved",
    "savings.schedule_failed",
  ]) {
    await send({ ...action, event });
    assert.equal(s.sent.at(-1).to, "member@example.invalid");
    assert.equal(s.claimRows.at(-1).member_id, member);
  }
  for (const event of [
    "member.registration_review",
    "savings.release_requested",
    "loan.applied",
    "service.applied",
    "wallet.deposit",
    "wallet.receipt_pending",
  ]) {
    await send({
      ...action,
      event,
      member: event.startsWith("wallet.") ? null : member,
    });
    assert.equal(s.sent.at(-1).to, "owner@example.invalid");
    assert.equal(s.claimRows.at(-1).member_id, null);
  }
  assert.equal(s.sent.length, 12);
});
test("savings decisions resolve the correct beneficiary and type from the cooperative's committed request", async () => {
  const s = emailState();
  const { notifySavingsDecision: notify } = await bundle(
    `export * from './lib/activity-sms'`,
    emailMocks,
  );
  s.kind = "withdrawal";
  await notify(crypto.randomUUID(), "req", "withdrawal_requests", "approve");
  await notify(org, "wrong", "savings_contribution_requests", "reject");
  assert.equal(s.sent.length, 0);
  await notify(org, "req", "withdrawal_requests", "disburse");
  await notify(org, "req", "savings_contribution_requests", "reject");
  s.kind = "contribution";
  await notify(org, "req", "savings_contribution_requests", "approve");
  assert.deepEqual(
    s.claimRows.map((x) => x.event),
    [
      "activity.savings.release_disbursed",
      "activity.savings.release_rejected",
      "activity.savings.contributed",
    ],
  );
  assert.ok(
    s.sent.every(
      (x) => x.to === "member@example.invalid" && x.text.includes("150.00"),
    ),
  );
});
test("bank transfer allocation only sends the confirmed net amount once to its assigned member", async () => {
  const s = emailState();
  const id = crypto.randomUUID();
  let replayed = false,
    confirmed = false;
  s.db.rpc = async () => ({ data: { success: true, replayed } });
  const from = s.db.from;
  s.db.from = (table) => {
    if (table !== "paystack_bank_receipts") return from(table);
    const filters = {};
    return {
      select() {
        return this;
      },
      eq(k, v) {
        filters[k] = v;
        return this;
      },
      async maybeSingle() {
        assert.deepEqual(filters, {
          organization_id: org,
          id,
          status: "member",
          mode: "live",
          member_id: member,
        });
        return {
          data: confirmed
            ? {
                member_id: member,
                reference: "TX",
                amount: "125.50",
                provider_fee: "2.10",
              }
            : null,
        };
      },
    };
  };
  const { POST } = await bundle(
    `export * from './app/api/cooperative/wallet/bank-receipts/route'`,
    {
      ...emailMocks,
      "@/lib/console/server": `export const cooperativeActor=async()=>({organizationId:"${org}",userId:"owner"}),recordAdminEvent=async()=>{}`,
      "next/server": "export const NextResponse=Response",
    },
  );
  const post = (memberId = member) =>
    POST(
      new Request("https://example.invalid", {
        method: "POST",
        body: JSON.stringify({
          receiptId: id,
          memberId,
          note: "Match bank payment",
          amount: 1000000,
        }),
      }),
    );
  await post(null);
  await post();
  confirmed = true;
  replayed = true;
  await post();
  assert.equal(s.sent.length, 0);
  replayed = false;
  await post();
  await post();
  assert.equal(s.sent.length, 1);
  assert.equal(s.sent[0].to, "member@example.invalid");
  assert.match(s.sent[0].text, /123\.40/);
});
test("login alerts are sent only for full sign-in events, bypass routine preferences, include Lagos time/device and only trusted IP data", async () => {
  const s = emailState();
  s.enabled = false;
  const { sendLoginEmail } = await bundle(
    `export {sendLoginEmail} from './lib/notification-email'`,
    emailMocks,
  );
  const actor = {
    email: "owner@example.invalid",
    organizationId: org,
    kind: "cooperative",
  };
  const request = req(
    {},
    {
      "user-agent": "Mozilla/5.0 (X11; Linux x86_64) Chrome/130.0",
      "x-forwarded-for": "203.0.113.12",
    },
  );
  await sendLoginEmail(request, actor, "login.password_verified");
  await sendLoginEmail(request, actor, "login.mfa_failed");
  assert.equal(s.sent.length, 0);
  const proxy = process.env.TRUST_PROXY_HEADERS,
    vercel = process.env.VERCEL;
  delete process.env.TRUST_PROXY_HEADERS;
  delete process.env.VERCEL;
  await sendLoginEmail(request, actor, "member.login_success");
  assert.match(s.sent[0].text, /Chrome/);
  assert.match(s.sent[0].text, /Linux/);
  assert.match(s.sent[0].text, /IP address: Unavailable/);
  process.env.TRUST_PROXY_HEADERS = "true";
  await sendLoginEmail(request, actor, "staff.login_success");
  assert.match(s.sent[1].text, /203\.0\.113\.12/);
  await sendLoginEmail(request, actor, "login.success");
  assert.equal(s.sent.length, 3);
  assert.ok(s.claimRows.every((r) => r.recipient === actor.email));
  if (proxy === undefined) delete process.env.TRUST_PROXY_HEADERS;
  else process.env.TRUST_PROXY_HEADERS = proxy;
  if (vercel === undefined) delete process.env.VERCEL;
  else process.env.VERCEL = vercel;
});
test("private email tracking rejects duplicate claims and browser access without changing historical SMS", async () => {
  const db = new PGlite();
  try {
    await db.exec(
      "create role anon;create role authenticated;create role service_role;create table organizations(id uuid primary key);create table members(id uuid primary key);",
    );
    await db.exec(
      readFileSync(
        root +
          "supabase/migrations/20261024142011_notification_email_delivery.sql",
        "utf8",
      ),
    );
    await db.exec(
      "insert into notification_email_deliveries(event_key,event,recipient) values('key','login.success','account@example.invalid')",
    );
    await assert.rejects(() =>
      db.exec(
        "insert into notification_email_deliveries(event_key,event,recipient) values('key','login.success','account@example.invalid')",
      ),
    );
    for (const role of ["anon", "authenticated"])
      assert.equal(
        (
          await db.query(
            `select has_table_privilege('${role}','notification_email_deliveries','SELECT,INSERT,UPDATE,DELETE') allowed`,
          )
        ).rows[0].allowed,
        false,
      );
    assert.equal(
      (
        await db.query(
          "select relrowsecurity from pg_class where relname='notification_email_deliveries'",
        )
      ).rows[0].relrowsecurity,
      true,
    );
  } finally {
    await db.close();
  }
});

test("cooperative inbox requires an active organisation administrator for reads and writes, even for staff with an admin role", async () => {
  const api = await bundle(
    "export * from './app/api/cooperative/inbox/route'",
    {
      "@/lib/console/server": `export const cooperativeActor=async()=>globalThis.__inboxActor;export const visibleAnnouncements=async()=>[]`,
      "@/lib/supabase/server": `export function createAdminClient(){return {from(table){if(table!=='organization_admins')throw Error("No delivery or flags should be queried");const q={select(){return q},eq(){return q},maybeSingle:async()=>({data:null})};return q}}}`,
    },
  );
  for (const actor of [
    null,
    { userId: "staff", organizationId: org, email: "other@example.invalid" },
  ]) {
    globalThis.__inboxActor = actor;
    assert.equal(
      (
        await api.GET(
          new Request(
            "https://example.invalid/api/cooperative/inbox?summary=1",
          ),
        )
      ).status,
      401,
    );
    assert.equal(
      (await api.POST(req({ field: "seen", keys: ["key"], value: true })))
        .status,
      401,
    );
  }
  delete globalThis.__inboxActor;
});
