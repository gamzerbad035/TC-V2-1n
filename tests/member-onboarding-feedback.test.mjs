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

test("generated member passwords satisfy the server policy and do not repeat across requests", async () => {
  const { generateMemberPassword, validPassword } = await bundle(
    'export * from "./lib/member-onboarding"; export { validPassword } from "./lib/auth-input";',
  );
  const passwords = new Set();
  for (let i = 0; i < 100; i++) {
    const password = generateMemberPassword();
    assert.ok(validPassword(password));
    passwords.add(password);
  }
  assert.equal(passwords.size, 100);
});

test("auth feedback survives document navigation, is scoped to the destination, expires and is consumed once", async () => {
  const map = new Map();
  globalThis.sessionStorage = {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => map.set(key, value),
    removeItem: (key) => map.delete(key),
  };
  const { queueAuthNotice, consumeAuthNotice } = await bundle(
    'export * from "./lib/auth-feedback";',
  );
  try {
    queueAuthNotice("signed_in", "/auth/cooperative");
    assert.equal(consumeAuthNotice("/auth/mfa"), null);
    assert.equal(consumeAuthNotice("/auth/cooperative"), "signed_in");
    assert.equal(consumeAuthNotice("/auth/cooperative"), null);
    queueAuthNotice("signed_out", "/member/login");
    assert.equal(consumeAuthNotice("/member/login"), "signed_out");
    queueAuthNotice("signed_out", "/staff/login");
    assert.equal(consumeAuthNotice("/staff/login", Date.now() + 31000), null);
    map.set("trustcoop-auth-notice-v1", '{"kind":"invented","createdAt":1}');
    assert.equal(consumeAuthNotice("/auth/login"), null);
    assert.equal(map.size, 0);
    globalThis.sessionStorage = {
      getItem() {
        throw Error("blocked");
      },
      setItem() {
        throw Error("blocked");
      },
      removeItem() {
        throw Error("blocked");
      },
    };
    assert.doesNotThrow(() => queueAuthNotice("signed_out", "/auth/login"));
    assert.equal(consumeAuthNotice("/auth/login"), null);
  } finally {
    delete globalThis.sessionStorage;
  }
});

test("owner member creation preserves the verified cooperative, reports email/wallet failures after creation and never returns a password", async () => {
  const s = {
    actor: {
      userId: "owner",
      email: "owner@example.invalid",
      kind: "cooperative",
      organizationId: "org-a",
    },
    writes: [],
    events: [],
    emailFailure: false,
    walletFailure: false,
    duplicate: false,
  };
  globalThis.__onboarding = s;
  const { POST } = await bundle(
    'export {POST} from "./app/api/cooperative/members/create/route";',
    {
      "next/server": `export const NextResponse={json:(data,init)=>new Response(JSON.stringify(data),{...init,headers:{'content-type':'application/json'}})}`,
      "@/lib/activity-sms": `export async function sendActivitySMS(){}`,
      "@/lib/staff-owner": `export async function staffOwner(){return globalThis.__onboarding.actor}`,
      "@/lib/auth-actions": `export async function sendMemberAction(member,purpose,setup){globalThis.__onboarding.invitation={purpose,setup};if(globalThis.__onboarding.emailFailure)throw Error('fixture email outage')}`,
      "@/lib/console/server": `export async function recordAdminEvent(request,actor,event,outcome,details){globalThis.__onboarding.events.push({actor,event,outcome,details});return true}`,
      bcryptjs: `export default {hash:async()=>"fixture-hash"}`,
      "@/lib/supabase/server": `export function createAdminClient(){return {from(table){let row;const filters=[];const q={select:()=>q,eq:(k,v)=>{filters.push([k,v]);return q},insert:value=>{row=value;globalThis.__onboarding.writes.push({table,row});return q},maybeSingle:async()=>({data:table==='organizations'?{id:'org-a',status:'active'}:globalThis.__onboarding.duplicate&&filters.some(([k])=>k==='email')?{id:'existing'}:null,error:null}),single:async()=>({data:{id:'member-a',member_id:'KABYTE583204',...row},error:null}),then:resolve=>resolve({error:table==='member_wallets'&&globalThis.__onboarding.walletFailure?{code:'fixture_failure'}:null})};return q}}}`,
    },
  );
  const body = {
    organizationId: "org-a",
    firstName: "Ada",
    lastName: "Member",
    email: "ada@example.invalid",
    phone: "+2348012345678",
  };
  const request = (data = body) =>
    new Request("https://example.invalid/api/cooperative/members/create", {
      method: "POST",
      body: JSON.stringify(data),
    });
  try {
    let response = await POST(request({ ...body, organizationId: "org-b" }));
    assert.equal(response.status, 403);
    assert.equal(s.writes.length, 0);
    response = await POST(request());
    let data = await response.json();
    assert.equal(response.status, 200);
    assert.equal(data.verificationEmailSent, true);
    assert.equal(data.walletReady, true);
    assert.equal(data.password, undefined);
    assert.equal(s.writes[0].row.organization_id, "org-a");
    assert.equal(s.writes[0].row.status, "active");
    assert.equal(s.writes[0].row.password_changed, false);
    assert.equal(s.writes[0].row.approved_by, "owner");
    assert.equal(s.invitation.purpose, "reset");
    assert.equal(s.writes[0].row.member_id, undefined);
    assert.equal(data.memberId, "KABYTE583204");
    assert.equal(s.invitation.setup.memberId, data.memberId);
    assert.equal(s.writes[0].row.email_verified, false);
    assert.equal(s.writes[1].row.balance, 0);
    assert.equal(s.events[0].event, "member.created");
    assert.equal(JSON.stringify(s.events).includes("fixture-hash"), false);
    s.emailFailure = true;
    s.walletFailure = true;
    response = await POST(request());
    data = await response.json();
    assert.equal(response.status, 200);
    assert.equal(data.success, true);
    assert.equal(data.verificationEmailSent, false);
    assert.equal(data.walletReady, false);
    s.actor = null;
    const writes = s.writes.length;
    assert.equal((await POST(request())).status, 403);
    assert.equal(s.writes.length, writes);
  } finally {
    delete globalThis.__onboarding;
  }
});

test("new-member form renders accessible dashboard sections and an initial review step", async () => {
  const { NewMemberForm } = await bundle(
    'export {NewMemberForm} from "./components/cooperative/new-member-form";',
    {
      "next/link": `import React from 'react';export function useLinkStatus(){return {pending:false}};export default function Link({href,children,...props}){return React.createElement('a',{href,...props},children)}`,
      sonner: `export const toast={success(){},error(){}}`,
    },
  );
  const html = renderToStaticMarkup(
    React.createElement(NewMemberForm, { organizationId: "org-a" }),
  );
  assert.match(html, /Member details/);
  assert.match(html, /Review details/);
  assert.match(html, /Membership onboarding/);
  assert.match(html, /autoComplete="given-name"/);
  assert.match(html, /autoComplete="email"/);
  assert.match(html, /email invitation/i);
  assert.doesNotMatch(
    html,
    /Set a password manually|Pending approval|Review and approve membership/,
  );
  assert.doesNotMatch(html, /Temporary Password|alert\(/);
});
