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

test("cooperative resends invitations and resets only to its scoped member, preserving approval and reporting provider failures", async () => {
  const id = crypto.randomUUID();
  const state = (globalThis.__accountMail = {
    verified: false,
    initial: true,
    sent: [],
    events: [],
    filters: [],
    blocked: false,
    fail: false,
    audit: true,
  });
  const { supportReset } = await bundle(
    'export {supportReset} from "./lib/account-support";',
    {
      "next/server": `export const NextResponse={json:(body,init)=>Response.json(body,init)}`,
      "@/lib/console/server": `export async function cooperativeActor(){return {organizationId:'org',userId:'owner'}}export async function platformActor(){return null}export async function recordAdminEvent(request,actor,event,outcome,details){globalThis.__accountMail.events.push({event,details});return globalThis.__accountMail.audit}`,
      "@/lib/auth-actions": `export async function allowAuthRequest(){return !globalThis.__accountMail.blocked}export async function sendMemberAction(member,purpose,setup){const s=globalThis.__accountMail;if(s.fail)throw Error('mail outage');s.sent.push({member,purpose,setup});return {messageId:'provider-id'}}`,
      "@/lib/email": `export async function sendEmail(){throw Error('Wrong portal email path')}`,
      "@/lib/supabase/server": `export function createAdminClient(){const s=globalThis.__accountMail;return {from(table){const q={select(){return q},eq(k,v){s.filters.push([k,v]);return q},async single(){return {data:{name:'Coop'}}},async maybeSingle(){return {data:{id:'${id}',organization_id:'org',email:'member@example.invalid',member_id:'MEM1',status:'active',email_verified:s.verified,password_changed:!s.initial}}}};return q}}}`,
    },
  );
  const request = (action) =>
    new Request("https://example.invalid/api/cooperative/support", {
      method: "POST",
      body: JSON.stringify({
        id,
        kind: "member",
        action,
        reason: "Member requested a new email",
      }),
    });
  assert.equal(
    (await supportReset(request("resend_account"), false)).status,
    200,
  );
  assert.equal(state.sent[0].purpose, "reset");
  assert.equal(state.sent[0].setup.memberId, "MEM1");
  assert.ok(
    state.filters.some(([k, v]) => k === "organization_id" && v === "org"),
  );
  assert.equal(state.events.at(-1).details.email_message_id, "provider-id");
  state.verified = true;
  assert.equal(
    (await supportReset(request("resend_account"), false)).status,
    409,
  );
  assert.equal(
    (await supportReset(request("password_reset"), false)).status,
    200,
  );
  assert.equal(state.sent.at(-1).setup, undefined);
  state.verified = false;
  state.initial = false;
  assert.equal(
    (await supportReset(request("resend_account"), false)).status,
    200,
  );
  assert.equal(state.sent.at(-1).purpose, "verify");
  state.fail = true;
  assert.equal(
    (await supportReset(request("resend_account"), false)).status,
    503,
  );
  state.fail = false;
  state.blocked = true;
  assert.equal(
    (await supportReset(request("password_reset"), false)).status,
    429,
  );
  delete globalThis.__accountMail;
});

test("delivery tracking resolves provider IDs from scoped server history and returns no email body or credentials", async () => {
  const id = crypto.randomUUID();
  const s = (globalThis.__mailStatus = {
    actor: true,
    member: true,
    tracked: true,
    event: "delivered",
    recipient: "member@example.invalid",
    filters: [],
    calls: 0,
  });
  const { GET } = await bundle(
    'export {GET} from "./app/api/cooperative/members/[id]/email-status/route";',
    {
      "next/server": `export const NextResponse={json:(body,init)=>Response.json(body,init)}`,
      "@/lib/console/server": `export async function cooperativeActor(){return globalThis.__mailStatus.actor?{organizationId:'org'}:null}`,
      "@/lib/supabase/server": `export function createAdminClient(){const s=globalThis.__mailStatus;return {from(table){const q={select(){return q},eq(k,v){s.filters.push([table,k,v]);return q},in(){return q},order(){return q},limit(){return q},async maybeSingle(){return {data:table==='members'?(s.member?{id:'${id}',email:'member@example.invalid'}:null):{created_at:'2026-10-24T10:00:00Z',details:{email_message_id:s.tracked?'provider-id':null}}}}};return q}}}`,
      resend: `export class Resend{emails={get:async(id)=>{const s=globalThis.__mailStatus;s.calls++;if(id!=='provider-id')throw Error('Untrusted ID');return {data:{last_event:s.event,to:[s.recipient],html:'PRIVATE EMAIL BODY'}}}}}`,
    },
  );
  process.env.RESEND_API_KEY = "fixture";
  const get = () =>
    GET(
      new Request(
        "https://example.invalid/api/member/email-status?messageId=attacker",
      ),
      { params: Promise.resolve({ id }) },
    );
  let r = await get();
  assert.equal(r.status, 200);
  let body = await r.json();
  assert.equal(body.status, "delivered");
  assert.doesNotMatch(
    JSON.stringify(body),
    /PRIVATE EMAIL BODY|provider-id|fixture/,
  );
  assert.ok(
    s.filters.filter(([, k, v]) => k === "organization_id" && v === "org")
      .length >= 3,
  );
  s.event = "bounced";
  body = await (await get()).json();
  assert.match(body.message, /not successfully delivered/);
  s.recipient = "other@example.invalid";
  assert.equal((await get()).status, 503);
  s.recipient = "member@example.invalid";
  s.tracked = false;
  const calls = s.calls;
  body = await (await get()).json();
  assert.equal(body.status, "untracked");
  assert.equal(s.calls, calls);
  s.member = false;
  assert.equal((await get()).status, 404);
  s.actor = false;
  assert.equal((await get()).status, 403);
  delete globalThis.__mailStatus;
});

test("email acceptance requires a provider message ID and preserves the plain-text setup alternative", async () => {
  const state = (globalThis.__providerSend = {
    response: { data: null, error: null },
    sent: null,
  });
  const { sendEmail } = await bundle('export {sendEmail} from "./lib/email";', {
    resend: `export class Resend{emails={send:async(input)=>{globalThis.__providerSend.sent=input;return globalThis.__providerSend.response}}}`,
  });
  process.env.RESEND_API_KEY = "fixture";
  assert.equal(
    (
      await sendEmail({
        to: "member@example.invalid",
        subject: "Setup",
        html: "<p>Setup</p>",
        text: "Setup instructions",
      })
    ).success,
    false,
  );
  state.response = { data: { id: "accepted-id" }, error: null };
  const accepted = await sendEmail({
    to: "member@example.invalid",
    subject: "Setup",
    html: "<p>Setup</p>",
    text: "Setup instructions",
  });
  assert.equal(accepted.success, true);
  assert.equal(accepted.messageId, "accepted-id");
  assert.ok(state.sent.text.startsWith("Setup instructions\n"));assert.match(state.sent.text, /info@coovantaos\.com\.ng/);assert.match(state.sent.html,/coovantaos-logo\.png/);
  const url="https://coovantaos.com.ng/api/unsubscribe?token=fixture"
  assert.equal(state.sent.headers["List-Unsubscribe"],undefined)
  await sendEmail({to:"newsletter@example.invalid",subject:"Issue",html:state.sent.html,unsubscribeUrl:url})
  assert.equal(state.sent.headers["List-Unsubscribe"],"<"+url+">")
  assert.equal(state.sent.headers["List-Unsubscribe-Post"],"List-Unsubscribe=One-Click")
  assert.equal(state.sent.html.match(/coovantaos-logo/g).length,1)
  delete globalThis.__providerSend;
});
