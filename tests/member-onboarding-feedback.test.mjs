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

test("invites deduplicate emails, require the owner and an enabled gateway, and never insert memberships", async () => {
  const state = (globalThis.__inv = { emails: [], ready: false });
  try {
    const { POST } = await bundle(
      'export {POST} from "./app/api/cooperative/members/create/route"',
      {
        "@/lib/staff-owner":
          'export const staffOwner=async()=>({organizationId:"one"})',
        "@/lib/cooperative-portal-url":
          'export const cooperativePortalUrl=async(_,url)=>"https://coop.invalid"+url',
        "@/lib/auth-actions":
          "export const allowAuthRequest=async()=>true,tokenHash=x=>x",
        "@/lib/email":
          "export const sendEmail=async x=>{globalThis.__inv.emails.push(x);return {success:true}}",
        "@/lib/email-brand": "export const escapeMail=x=>x",
        "@/lib/supabase/server":
          'export function createAdminClient(){const q={select:()=>q,eq:()=>q,single:async()=>({data:{name:"Coop",member_registration_id:"REG123456"}})};return {rpc:async()=>({data:{ready:globalThis.__inv.ready}}),from:name=>{if(name!=="organizations")throw Error(name);return q}}}',
      },
    );
    const submit = (org, confirm = true) =>
      POST(
        new Request("https://coop.invalid/api", {
          method: "POST",
          headers: { origin: "https://coop.invalid" },
          body: JSON.stringify({
            org,
            confirm,
            emails: ["a@example.org", "A@example.org"],
          }),
        }),
      );
    assert.equal((await submit("two")).status, 403);
    assert.equal((await submit("one", false)).status, 400);
    assert.equal((await submit("one")).status, 409);
    assert.equal(state.emails.length, 0);
    state.ready = true;
    assert.equal((await submit("one")).status, 200);
    assert.equal(state.emails.length, 1);
    assert.match(state.emails[0].html, /member.signup[?]reg_id=REG123456/);
  } finally {
    delete globalThis.__inv;
  }
});
test("invitation preview has no owner-created password or activation control", async () => {
  const { NewMemberForm } = await bundle(
    'export {NewMemberForm} from "./components/cooperative/new-member-form"',
    { "@/components/ui/button": 'export const Button="button"' },
  );
  const html = renderToStaticMarkup(
    React.createElement(NewMemberForm, { org: "one" }),
  );
  assert.match(html, /Review invitations/);
  assert.doesNotMatch(html, /password|Activate/);
});

test("multipart application requires all details and consent, never returns sensitive fields or accepts a client-supplied review", async () => {
  const state = (globalThis.__application = {
    writes: [],
    ready: true,
    bvn: false,
  });
  try {
    const { POST } = await bundle(
      'export {POST} from "./app/api/member/auth/register/route"',
      {
        "next/server": "export const NextResponse=Response",
        "@/lib/tenant-host": 'export const requestTenant=async()=>({id:"one"})',
        "@/lib/turnstile": "export const guardTurnstile=async()=>null",
        "@/lib/activity-sms": "export const sendActivitySMS=async()=>{}",
        "@/lib/auth-actions":
          "export const allowAuthRequest=async()=>true,sendMemberAction=async()=>{}",
        "@/lib/credential-photo":
          "export async function photo(f){if(!f)throw Error();return f.name}",
        bcryptjs: 'export default {hash:async()=>"test-hash"}',
        "@/lib/supabase/server": `export function createAdminClient(){const s=globalThis.__application;return {
 from(table){const q={select:()=>q,eq:()=>q,maybeSingle:async()=>({data:table==="organizations"?{member_registration_id:"REG123456",subscription_end_date:"2099-01-01",subscription_status:"active",status:"active"}:null})};return q},
 rpc:async(n,args)=>{if(n==="enrolment_status")return {data:{ready:s.ready,bvn:s.bvn}};if(n!=="submit_membership")throw Error(n);s.writes.push(args);return {data:{id:"member",member_id:"TEST583204"}}}}}`,
      },
    );
    const form = {
      organizationId: "one",
      registrationId: "REG123456",
      firstName: "Ada",
      lastName: "Test",
      email: "ada@example.invalid",
      phone: "08000000001",
      date_of_birth: "1994-06-01",
      address: "Example Street",
      occupation: "Driver",
      employer: "Self-employed",
      monthly_income: "123000",
      bank_name: "Example Bank",
      bank_code: "234",
      bank_account_name: "Ada Test",
      bank_account_number: "0123456789",
      next_of_kin_name: "Test B",
      next_of_kin_relationship: "Sibling",
      next_of_kin_phone: "08000000002",
      password: "Example1!",
      consent: "yes",
      status: "active",
    };
    async function send(overrides = {}, skip = "") {
      const b = new FormData();
      for (const [k, v] of Object.entries({ ...form, ...overrides }))
        b.set(k, v);
      for (const k of ["portrait", "selfie", "document"])
        if (k !== skip) b.append(k, new Blob(["fake"]), k);
      return POST(
        new Request("https://coop.invalid/api", {
          method: "POST",
          headers: { origin: "https://coop.invalid" },
          body: b,
        }),
      );
    }
    assert.equal((await send({ organizationId: "two" })).status, 403);
    assert.equal((await send({ employer: "" })).status, 400);
    assert.equal((await send({}, "document")).status, 400);
    assert.equal((await send({ bvn: "11111111111" })).status, 400);
    state.ready = false;
    assert.equal((await send()).status, 409);
    state.ready = true;
    state.bvn = true;
    assert.equal((await send({ bvn: "11111111111" })).status, 400);
    assert.equal(state.writes.length, 0);
    const accepted = await send({ bvn: "11111111111", bvnConsent: "yes" });
    assert.equal(accepted.status, 200);
    assert.doesNotMatch(await accepted.text(), /11111111111|Example1!|hash/);
    assert.equal(state.writes.length, 1);
    assert.equal(state.writes[0].p_form.status, undefined);
    assert.equal(state.writes[0].p_form.bvn, undefined);
    assert.equal(state.writes[0].p_bvn, "11111111111");
  } finally {
    delete globalThis.__application;
  }
});
