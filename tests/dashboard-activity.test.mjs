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

test("staff, cooperative and member sign-ins preserve sanitized locations and identify real sign-in events", async () => {
  const { signInDetails, isSignInEvent, clientDevice } = await bundle(
    'export * from "./lib/sign-in-location"; export * from "./lib/client-device";',
  );
  const location = {
    status: "granted",
    latitude: 6.524379,
    longitude: 3.379206,
    accuracy_m: 20,
    captured_at: new Date().toISOString(),
  };
  const current = signInDetails({
    signInLocation: location,
    password: "never log this",
  });
  assert.deepEqual(signInDetails({ loginLocation: location }), current);
  assert.equal(current.login_location.latitude, 6.52);
  assert.equal(current.login_location.accuracy_m, 1500);
  assert.equal(JSON.stringify(current).includes("password"), false);
  assert.equal(
    signInDetails({
      signInLocation: { ...location, captured_at: "2000-01-01" },
    }).login_location.status,
    "unavailable",
  );
  assert.deepEqual(
    signInDetails({ signInLocation: { status: "denied", latitude: 99 } })
      .login_location,
    { status: "denied", source: "browser_reported" },
  );
  for (const event of [
    "staff.login_success",
    "staff.login_failed",
    "staff.mfa_failed",
    "cooperative.login_failed",
    "login.success",
    "member.login_success",
    "member.login_failed",
  ])
    assert.ok(isSignInEvent(event));
  assert.equal(isSignInEvent("staff.created"), false);
  assert.equal(
    clientDevice(
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/141.0.0.0 Safari/537.36 Edg/141.0.0.0",
    ).browser,
    "Edge",
  );
  assert.deepEqual(
    clientDevice(
      "Mozilla/5.0 (Linux; Android 14) Chrome/141.0 Mobile Safari/537.36",
    ),
    { browser: "Chrome", os: "Android", device: "Mobile" },
  );
  assert.deepEqual(clientDevice(null), {
    browser: "Unknown browser",
    os: "Unknown OS",
    device: "Unknown device",
  });
  assert.equal(clientDevice("curl/8.0").device, "Unknown device");
});

test("activity writes retain observed request metadata and report storage failures without fabricating data", async () => {
  globalThis.__activityWrites = [];
  globalThis.__activityError = null;
  const { recordAdminEvent, requestMetadata } = await bundle(
    'export * from "./lib/console/server";',
    {
      "@/lib/supabase/server": `export function createClient(){}; export function createAdminClient(){return {from:table=>({insert:async row=>{globalThis.__activityWrites.push({table,row});return {error:globalThis.__activityError}}})}}`,
      "@/lib/platform-access": `export function verifiedPlatformActor(){}; export function isTemporaryAuthError(){}; export const PLATFORM_ACCESS_UNAVAILABLE='unavailable'`,
      "@/lib/cooperative-access": `export function cooperativeLoginScope(){}; export function cooperativeMfaSatisfied(){}`,
    },
  );
  const before = {
    VERCEL: process.env.VERCEL,
    TRUST_PROXY_HEADERS: process.env.TRUST_PROXY_HEADERS,
  };
  try {
    process.env.VERCEL = "1";
    const request = new Request("https://example.invalid", {
      headers: {
        "x-vercel-forwarded-for": "203.0.113.9",
        "x-forwarded-for": "198.51.100.8",
        "user-agent": "Actual request browser",
      },
    });
    assert.equal(requestMetadata(request).ip_address, "203.0.113.9");
    assert.equal(
      await recordAdminEvent(
        request,
        {
          userId: "actor",
          email: "a@example.invalid",
          organizationId: "org",
          kind: "cooperative",
        },
        "staff.login_success",
        "success",
        { staff_id: "staff" },
      ),
      true,
    );
    const { table, row } = globalThis.__activityWrites[0];
    assert.equal(table, "admin_access_events");
    assert.equal(row.ip_source, "trusted_proxy");
    assert.equal(row.user_agent, "Actual request browser");
    assert.equal(row.organization_id, "org");
    assert.equal(row.details.demo, undefined);
    assert.equal(
      requestMetadata(
        new Request("https://example.invalid", {
          headers: { "x-vercel-forwarded-for": "not-an-ip" },
        }),
      ).ip_source,
      "unavailable",
    );
    const absent = requestMetadata(new Request("https://example.invalid"));
    assert.equal(absent.ip_address, null);
    assert.equal(absent.user_agent, null);
    delete process.env.VERCEL;
    delete process.env.TRUST_PROXY_HEADERS;
    assert.equal(
      requestMetadata(
        new Request("https://example.invalid", {
          headers: { "x-forwarded-for": "203.0.113.7" },
        }),
      ).ip_source,
      "reported_header",
    );
    globalThis.__activityError = { code: "fixture_failure" };
    assert.equal(
      await recordAdminEvent(request, null, "login.failed", "failure"),
      false,
    );
  } finally {
    for (const [key, value] of Object.entries(before))
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    delete globalThis.__activityWrites;
    delete globalThis.__activityError;
  }
});

test("member login records success and wrong-password attempts in the verified cooperative without logging credentials", async () => {
  const state = { valid: true, dbError: null, events: [], sessions: 0 };
  globalThis.__memberActivity = state;
  const { POST } = await bundle(
    'export { POST } from "./app/api/member/auth/login/route";',
    {
      "next/server": `export const NextResponse={json:(data,init)=>new Response(JSON.stringify(data),{...init,headers:{"content-type":"application/json"}})}`,
      "@/lib/auth-actions": `export async function allowAuthRequest(){return true}`,
      "@/lib/member-auth": `export async function createMemberSession(){globalThis.__memberActivity.sessions++;return 'session'}`,
      bcryptjs: `export default {compare:async()=>globalThis.__memberActivity.valid}`,
      "@/lib/console/server": `export async function recordAdminEvent(request,actor,event,outcome,details){globalThis.__memberActivity.events.push({actor,event,outcome,details});return true}`,
      "@/lib/supabase/server": `export function createAdminClient(){return {from(){const q={select:()=>q,eq:()=>q,update:()=>q,limit:async()=>({data:[{id:'member-a',organization_id:'org-a',email:'member@example.invalid',member_id:'MEM-A',password_hash:'hash',email_verified:true,status:'active',organizations:{id:'org-a',status:'active'}}],error:globalThis.__memberActivity.dbError}),then:r=>r({error:null})};return q}}}`,
    },
  );
  const request = () =>
    new Request("https://example.invalid/api/member/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "member@example.invalid",
        password: "private-credential",
        signInLocation: { status: "denied" },
      }),
    });
  assert.equal((await POST(request())).status, 200);
  assert.equal(state.events[0].event, "member.login_success");
  assert.equal(state.events[0].actor.organizationId, "org-a");
  assert.equal(state.events[0].actor.userId, null);
  assert.equal(state.events[0].details.member_id, "member-a");
  assert.equal(state.events[0].details.login_location.status, "denied");
  assert.equal(
    JSON.stringify(state.events).includes("private-credential"),
    false,
  );
  state.valid = false;
  assert.equal((await POST(request())).status, 401);
  assert.equal(state.events[1].event, "member.login_failed");
  assert.equal(state.sessions, 1);
  state.dbError = { code: "network" };
  assert.equal((await POST(request())).status, 503);
  assert.equal(state.events.length, 2);
  delete globalThis.__memberActivity;
});

test("SMS history reflects provider responses, rejects balance-only success, and never writes nonexistent broadcast columns", async () => {
  const state = { events: [], calls: 0, accepted: false };
  globalThis.__smsActivity = state;
  const { POST } = await bundle(
    'export { POST } from "./app/api/cooperative/sms/send/route";',
    {
      "next/server": `export const NextResponse={json:(data,init)=>new Response(JSON.stringify(data),{...init,headers:{"content-type":"application/json"}})}`,
      "@/lib/staff-owner": `export async function staffOwner(){return {userId:'owner',organizationId:'org-a',organization:{name:'A',status:'active',subscription_status:'active',subscription_end_date:'2099-01-01',subscription_plan:'premium_monthly'}}}`,
      "@/lib/utils/subscription-access": `export function getSubscriptionLimits(){return {hasSMSNotifications:true}}`,
      "@/lib/supabase/server": `export function createAdminClient(){return {rpc:async()=>({data:'reserved'}),from(table){
if(table==='members'){const m={select:()=>m,eq:()=>m,in:()=>m,then:resolve=>resolve({data:[{id:'11111111-1111-4111-8111-111111111111',phone:'08012345678'},{id:'11111111-1111-4111-8111-111111111112',phone:'+2348012345678'}]})};return m}
if(table==='member_sms_units'){const q={update:()=>q,eq:()=>q,select:()=>q,single:async()=>({data:{position:0}})};return q}
throw Error('Unexpected broadcast write')}}}`,
      "@/lib/auth-actions": `export const allowAuthRequest=async()=>true`,
      "@/lib/console/server": `export async function recordAdminEvent(request,actor,event,outcome,details){globalThis.__smsActivity.events.push({actor,event,outcome,details});return true}`,
    },
  );
  const originalFetch = globalThis.fetch;
  const originalKey = process.env.TERMII_API_KEY,
    originalSender = process.env.TERMII_SENDER_ID;
  process.env.TERMII_API_KEY = "fixture";
  process.env.TERMII_SENDER_ID = "N-Alert";
  globalThis.fetch = async () => {
    state.calls++;
    return Response.json(
      state.accepted ? { message_id: "provider-result" } : { balance: 1000 },
    );
  };
  const request = (organizationId = "org-a") =>
    new Request("https://example.invalid/api/cooperative/sms/send", {
      method: "POST",
      body: JSON.stringify({
        organizationId,
        title: "Notice",
        message: "Maintenance notice",
        requestId: crypto.randomUUID(),
        memberIds: [
          "11111111-1111-4111-8111-111111111111",
          "11111111-1111-4111-8111-111111111112",
        ],
        phones: ["2348012345678", "2348012345678"],
        preview: "A: Maintenance notice",
      }),
    });
  try {
    let response = await POST(request());
    let result = await response.json();
    assert.equal(result.success, false);
    assert.equal(state.events[0].details.accepted_count, 0);
    assert.equal(state.events[0].outcome, "info");
    state.accepted = true;
    response = await POST(request());
    result = await response.json();
    assert.equal(result.success, true);
    assert.equal(result.historySaved, true);
    assert.equal(state.events[1].event, "sms.dispatch");
    assert.equal(state.events[1].details.status, "accepted");
    assert.equal(state.events[1].details.message, "A: Maintenance notice");
    assert.equal(JSON.stringify(state.events).includes("08012345678"), false);
    assert.equal((await POST(request("other-org"))).status, 403);
    assert.equal(state.calls, 2);
  } finally {
    globalThis.fetch = originalFetch;
    for (const [key, value] of Object.entries({
      TERMII_API_KEY: originalKey,
      TERMII_SENDER_ID: originalSender,
    }))
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    delete globalThis.__smsActivity;
  }
});
