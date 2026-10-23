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

test("automatic receiving setup waits for authorization/gateway and recovers provider accounts without fabricated numbers", async () => {
  const s = {
    org: {
      id: "org",
      email: "org@example.invalid",
      phone: "+2348012345678",
      receiving_account_consent: false,
    },
    gateway: { is_enabled: false },
    owner: { full_name: "Demo Owner" },
    saved: [],
    calls: 0,
    fail: false,
  };
  globalThis.__setup = s;
  const { ensureCooperativeAccount } = await bundle(
    'export {ensureCooperativeAccount} from "./lib/cooperative-account-setup";',
    {
      "@/lib/supabase/server": `export function createAdminClient(){return {from(table){const q={select:()=>q,eq:()=>q,single:async()=>({data:table==='organizations'?globalThis.__setup.org:globalThis.__setup.owner}),maybeSingle:async()=>({data:globalThis.__setup.gateway}),upsert:async row=>{globalThis.__setup.saved.push(row);return {error:null}}};return q}}}`,
      "@/lib/cooperative-receiving-account": `import {z} from 'zod';export const accountProfile=z.object({first_name:z.string().min(2),last_name:z.string().min(2),email:z.string().email(),phone:z.string().min(10),consent:z.literal(true)});export async function generateReceivingAccount(org,input){globalThis.__setup.calls++;if(globalThis.__setup.fail)throw Error('provider pending');return {account_number:'1234567890',mode:'test'}}`,
    },
  );
  try {
    assert.equal(
      (await ensureCooperativeAccount("org")).status,
      "authorization_required",
    );
    assert.equal(s.calls, 0);
    s.org.receiving_account_consent = true;
    assert.equal(
      (await ensureCooperativeAccount("org")).status,
      "waiting_gateway",
    );
    assert.equal(s.calls, 0);
    s.gateway.is_enabled = true;
    s.fail = true;
    assert.equal(
      (await ensureCooperativeAccount("org")).status,
      "needs_review",
    );
    s.fail = false;
    const active = await ensureCooperativeAccount("org");
    assert.equal(active.status, "active");
    assert.equal(active.account.account_number, "1234567890");
    s.owner.full_name = "Only";
    assert.equal(
      (await ensureCooperativeAccount("org")).status,
      "profile_required",
    );
  } finally {
    delete globalThis.__setup;
  }
});
test("cooperative payment endpoints redact managed credentials and refuse owner edits", async () => {
  const s = { changed: false };
  globalThis.__managed = s;
  const { GET, POST } = await bundle(
    'export {GET,POST} from "./app/api/cooperative/paystack-settings/route";',
    {
      "next/server": `export const NextResponse={json:(data,init)=>Response.json(data,init)}`,
      "@/lib/admin-auth": `export async function getAdminSession(){return {organizationId:'org',userId:'owner'}}`,
      "@/lib/console/server": `export async function recordAdminEvent(){return true}`,
      "@/lib/cooperative-account-setup": `export async function ensureCooperativeAccount(){throw Error('must not run')}`,
      "@/lib/supabase/server": `export function createAdminClient(){return {from(){const q={select:()=>q,eq:()=>q,maybeSingle:async()=>({data:{id:'settings',public_key:'pk_test_hidden',secret_key:'sk_test_hidden',is_enabled:true,managed_by_platform:true}}),update(){globalThis.__managed.changed=true;return q}};return q}}}`,
    },
  );
  try {
    const r = await GET();
    const d = await r.json();
    assert.equal(d.settings.managed_by_platform, true);
    assert.equal(d.settings.public_key, "");
    assert.ok(!JSON.stringify(d).includes("sk_test_hidden"));
    const p = await POST(
      new Request("https://example.invalid/api", {
        method: "POST",
        body: JSON.stringify({ public_key: "pk_test_new", is_enabled: false }),
      }),
    );
    assert.equal(p.status, 403);
    assert.equal(s.changed, false);
  } finally {
    delete globalThis.__managed;
  }
});
test("support reset cannot target a cooperative owner from the cooperative portal or a member in another tenant", async () => {
  const s = { filters: [], mail: 0 };
  globalThis.__support = s;
  const { supportReset } = await bundle(
    'export {supportReset} from "./lib/account-support";',
    {
      "next/server": `export const NextResponse={json:(data,init)=>Response.json(data,init)}`,
      "@/lib/console/server": `export async function platformActor(){return null}export async function cooperativeActor(){return {organizationId:'tenant-a',userId:'owner'}}export async function recordAdminEvent(){return true}`,
      "@/lib/auth-actions": `export async function allowAuthRequest(){return true}export async function sendMemberAction(){globalThis.__support.mail++}`,
      "@/lib/email": `export async function sendEmail(){globalThis.__support.mail++;return {success:true}}`,
      "@/lib/supabase/server": `export function createAdminClient(){return {from(){const q={select:()=>q,eq:(k,v)=>{globalThis.__support.filters.push([k,v]);return q},maybeSingle:async()=>({data:null})};return q}}}`,
    },
  );
  const request = (kind) =>
    new Request("https://example.invalid/api", {
      method: "POST",
      body: JSON.stringify({
        id: crypto.randomUUID(),
        kind,
        reason: "Customer requested account recovery",
      }),
    });
  try {
    assert.equal(
      (await supportReset(request("cooperative"), false)).status,
      403,
    );
    assert.equal((await supportReset(request("member"), false)).status, 404);
    assert.ok(
      s.filters.some(([k, v]) => k === "organization_id" && v === "tenant-a"),
    );
    assert.equal(s.mail, 0);
    assert.equal((await supportReset(request("member"), true)).status, 403);
  } finally {
    delete globalThis.__support;
  }
});

test("receiving setup metadata is private and existing registrations do not gain invented authorization", async () => {
  const db = new PGlite();
  try {
    await db.exec(readFileSync(root + "tests/fixtures/schema.sql", "utf8"));
    const migration = readdirSync(root + "supabase/migrations").find((f) =>
      f.endsWith("_managed_gateway_support.sql"),
    );
    await db.exec(
      readFileSync(root + "supabase/migrations/" + migration, "utf8"),
    );
    const r = await db.query(
      "select column_default from information_schema.columns where table_schema='public' and table_name='organizations' and column_name='receiving_account_consent'",
    );
    assert.equal(r.rows[0].column_default, "false");
    await db.exec("set role authenticated");
    await assert.rejects(
      db.query("select * from cooperative_receiving_setup"),
      /permission denied/,
    );
    await db.exec("reset role");
  } finally {
    await db.close();
  }
});

test("cooperative support payment searches keep every source scoped to the signed-in tenant", async () => {
  const { supportLookup } = await bundle(
    'export {supportLookup} from "./lib/account-support";',
    {
      "next/server": `export const NextResponse={json:(data,init)=>Response.json(data,init)}`,
      "@/lib/console/server": `export async function platformActor(){return null}export async function cooperativeActor(){return {organizationId:'tenant-a',userId:'owner'}}export async function recordAdminEvent(){return true}`,
      "@/lib/auth-actions": `export async function allowAuthRequest(){return true}export async function sendMemberAction(){throw Error('No mail on lookup')}`,
      "@/lib/email": `export async function sendEmail(){throw Error('No mail on lookup')}`,
      "@/lib/supabase/server": `export function createAdminClient(){return {from(table){let scoped=false;const q={select:()=>q,order:()=>q,limit:()=>q,or:()=>q,in:()=>q,ilike:()=>q,eq:(k,v)=>{if((k==='organization_id'||k==='id')&&v==='tenant-a')scoped=true;return q},then(resolve){if(!scoped)throw Error('Unscoped tenant lookup');resolve({data:table==='organizations'||table==='members'?[]:[{organization_id:'tenant-a',reference:'REF-OWN',reference_number:'REF-OWN',amount:100,status:'completed'}],error:null})}};return q}}}`,
    },
  );
  const r = await supportLookup(
    new Request("https://example.invalid/api?q=REF-OWN"),
    false,
  );
  assert.equal(r.status, 200);
  const d = await r.json();
  assert.equal(d.payments.length, 3);
  assert.ok(d.payments.every((p) => p.organization_id === "tenant-a"));
  assert.ok(!d.payments.some((p) => p.source === "Subscription"));
});
