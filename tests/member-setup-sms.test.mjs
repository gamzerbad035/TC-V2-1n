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

test("setup invitations contain a single-use reset link and escaped cooperative details, never a password", async () => {
  const state = (globalThis.__setup = {
    rows: [],
    mail: null,
    fail: false,
    deleted: null,
  });
  const { sendMemberAction, tokenHash } = await bundle(
    'export * from "./lib/auth-actions";',
    {
      "@/lib/supabase/server": `export function createAdminClient(){const s=globalThis.__setup;return {from(){return {async insert(row){s.rows.push(row);return {error:null}},delete(){return {async eq(key,value){s.deleted=value}}}}}}}`,
      "@/lib/email": `export const emailTemplates={};export async function sendEmail(mail){globalThis.__setup.mail=mail;return {success:!globalThis.__setup.fail}}`,
    },
  );
  process.env.NEXT_PUBLIC_SITE_URL = "https://trustcoop.example";
  await sendMemberAction(
    { id: "member", email: "member@example.invalid" },
    "reset",
    { cooperativeName: "<Coop & friends>", memberId: "MEM123" },
  );
  const link = state.mail.html.match(/href="([^"]+)"/)[1];
  const url = new URL(link);
  const token = url.searchParams.get("token");
  assert.equal(url.searchParams.get("purpose"), "reset");
  assert.equal(url.searchParams.get("setup"), "1");
  assert.equal(state.rows[0].token_hash, tokenHash(token));
  assert.equal(state.rows[0].purpose, "reset");
  assert.ok(Date.parse(state.rows[0].expires_at) > Date.now() + 3590000);
  assert.match(state.mail.html, /&lt;Coop &amp; friends&gt;/);
  assert.match(state.mail.html, /membership is approved/);
  assert.doesNotMatch(
    state.mail.html,
    /Initial password|temporary password|<Coop/,
  );
  state.fail = true;
  await assert.rejects(
    sendMemberAction(
      { id: "member", email: "member@example.invalid" },
      "reset",
      { cooperativeName: "Coop", memberId: "MEM123" },
    ),
  );
  assert.equal(state.deleted, state.rows[1].token_hash);
  delete globalThis.__setup;
});

test("activity SMS uses action-specific wording and a persistent claim, and cannot fail the committed action", async () => {
  const s = (globalThis.__sms = {
    claims: new Set(),
    sent: [],
    writes: [],
    down: false,
  });
  const { sendActivitySMS, activitySMSText } = await bundle(
    'export * from "./lib/activity-sms";',
    {
      "@/lib/supabase/server": `export function createAdminClient(){const s=globalThis.__sms;return {from(table){const q={select(){return q},eq(){return q},async single(){return {data:{name:'Coop'},error:null}},update(row){s.writes.push(row);return q},then(resolve){resolve({error:null})}};return q},async rpc(name,args){if(s.down)throw Error('fixture outage');if(s.claims.has(args.p_key))return {data:null};s.claims.add(args.p_key);return {data:{phone:'+2348012345678'}}}}}`,
      "@/lib/sms": `export async function sendSMS(input){globalThis.__sms.sent.push(input);return {success:true}}`,
    },
  );
  assert.match(
    activitySMSText("loan.approved", "Coop", "REF", 100),
    /Disbursement is a separate step/,
  );
  assert.match(
    activitySMSText("wallet.withdrawal_pending", "Coop", "REF", 100),
    /Awaiting payment confirmation/,
  );
  assert.match(
    activitySMSText("wallet.deposit", "Coop", "REF", 1200.35),
    /NGN 1,200.35/,
  );
  await sendActivitySMS({
    org: "org",
    member: "member",
    event: "wallet.deposit",
    reference: "REF",
    amount: 100,
  });
  await sendActivitySMS({
    org: "org",
    member: "member",
    event: "wallet.deposit",
    reference: "REF",
    amount: 100,
  });
  assert.equal(s.sent.length, 1);
  assert.equal(s.writes[0].status, "sent");
  await sendActivitySMS({
    org: "other",
    member: "member",
    event: "wallet.deposit",
    reference: "REF",
    amount: 100,
  });
  assert.equal(s.sent.length, 2);
  s.down = true;
  await sendActivitySMS({
    org: "org",
    event: "member.created",
    reference: "NEXT",
  });
  assert.equal(s.sent.length, 2);
  delete globalThis.__sms;
});

test("SMS delivery claims are private, tenant-bound, deduplicated, preference-aware and quota-limited", async () => {
  const db = new PGlite();
  try {
    await db.exec(`create role anon;create role authenticated;create role service_role;
      create table organizations(id uuid primary key,name text,status text,sms_alerts_enabled boolean,subscription_status text,subscription_end_date timestamptz,subscription_plan text,phone text,notification_phone text);
      create table members(id uuid primary key,organization_id uuid,phone text,status text);`);
    const file = readdirSync(root + "supabase/migrations").find((x) =>
      x.endsWith("_action_sms_delivery.sql"),
    );
    await db.exec(readFileSync(root + "supabase/migrations/" + file, "utf8"));
    const org = crypto.randomUUID(),
      other = crypto.randomUUID(),
      member = crypto.randomUUID();
    await db.query(
      `insert into organizations values($1,'Coop','active',true,'active',now()+interval '1 month','standard_monthly','08012345678',null),($2,'Other','active',true,'active',now()+interval '1 month','premium_monthly','08012345678',null)`,
      [org, other],
    );
    await db.query(`insert into members values($1,$2,'08012345678','active')`, [
      member,
      org,
    ]);
    const claim = async (tenant, key, who = member) =>
      (
        await db.query(
          `select claim_activity_sms($1,$2,$3,'wallet.deposit','Deposit confirmed') as result`,
          [tenant, who, key],
        )
      ).rows[0].result;
    assert.equal(await claim(other, "cross"), null);
    assert.ok((await claim(org, "first")).phone);
    assert.equal(await claim(org, "first"), null);
    await db.query(
      "update organizations set sms_alerts_enabled=false where id=$1",
      [org],
    );
    assert.equal(await claim(org, "disabled"), null);
    await db.query(
      "update organizations set sms_alerts_enabled=true,subscription_plan='basic_monthly' where id=$1",
      [org],
    );
    assert.equal(await claim(org, "basic"), null);
    await db.query(
      "update organizations set subscription_plan='standard_monthly' where id=$1",
      [org],
    );
    await db.query(
      `insert into activity_sms_deliveries(event_key,organization_id,event,message) select 'bulk-'||g,$1,'fixture','fixture' from generate_series(1,499)g`,
      [org],
    );
    assert.equal(await claim(org, "over-quota"), null);
    for (const role of ["anon", "authenticated"]) {
      const grants = (
        await db.query(
          `select has_table_privilege($1,'activity_sms_deliveries','select') as read,has_function_privilege($1,'claim_activity_sms(uuid,uuid,text,text,text)','execute') as call`,
          [role],
        )
      ).rows[0];
      assert.equal(grants.read, false);
      assert.equal(grants.call, false);
    }
  } finally {
    await db.close();
  }
});
