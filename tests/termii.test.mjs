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
import { createHmac } from "node:crypto";
test("Termii units normalize Nigerian numbers and count multipart messages including Unicode", async () => {
  const { smsPhone, smsParts, memberNotice } = await bundle(
    "export * from './lib/sms-policy'",
  );
  for (const p of ["+234 912 664 2933", "09126642933", "9126642933"])
    assert.equal(smsPhone(p), "2349126642933");
  for (const p of ["abc09126642933", "23401234567890", "12025550101", ""])
    assert.equal(smsPhone(p), "");
  assert.equal(smsParts("a".repeat(160)).units, 1);
  assert.equal(smsParts("a".repeat(161)).units, 2);
  assert.equal(smsParts("₦".repeat(71)).units, 2);
  assert.equal(smsParts(memberNotice("Cooperative", "a".repeat(155))).units, 2);
});
test("Tenant SMS reservations enforce plan, expiry, shared OTP units, deduplication, rollover and isolated history", async () => {
  const db = new PGlite();
  const a = crypto.randomUUID(),
    b = crypto.randomUUID();
  try {
    await db.exec(
      "create role service_role;create role authenticated;create role anon;create table organizations(id uuid primary key,status text,subscription_plan text, subscription_status text,subscription_end_date timestamptz);",
    );
    await db.exec(
      readFileSync(
        "supabase/migrations/20261219160000_termii_member_sms.sql",
        "utf8",
      ),
    );
    await db.query(
      "insert into organizations values ($1,'active','basic_monthly','active',now()+interval '1 day'),($2,'approved','premium_monthly','active',now()+interval '1 day')",
      [a, b],
    );
    async function claim(key, count = 1, n = 1, kind = "notice", org = a) {
      return (
        await db.query("select reserve_member_sms($1,$2,$3,$4,$5) as claim", [
          org,
          key,
          count,
          n,
          kind,
        ])
      ).rows[0].claim;
    }
    assert.equal(await claim("blocked"), "blocked");
    await db.query(
      "update organizations set subscription_plan='standard_annual' where id=$1",
      [a],
    );
    assert.equal(await claim("batch", 249, 2), "reserved");
    assert.equal(await claim("batch", 249, 2), "duplicate");
    assert.equal(await claim("code", 1, 1, "otp"), "reserved");
    assert.equal(await claim("over", 1, 2), "limit");
    assert.equal(await claim("last"), "reserved");
    assert.equal(await claim("over", 1, 1, "otp"), "limit");
    assert.equal(await claim("batch", 500, 5, "notice", b), "reserved");
    await db.exec(
      "update member_sms_units set state='rejected' where dispatch_key='last'; update member_sms_units set state='failed' where dispatch_key='code'",
    );
    assert.equal(await claim("retry"), "reserved");
    assert.equal(await claim("limit"), "limit");
    const history = (
      await db.query(
        "select * from member_sms_history($1,array['batch','code']) order by dispatch_key",
        [a],
      )
    ).rows;
    assert.equal(Number(history[0].used), 498);
    assert.equal(Number(history[1].failed), 1);
    await db.query(
      "update member_sms_units set created_at=date_trunc('month',now() at time zone 'Africa/Lagos') at time zone 'Africa/Lagos' - interval '1 second' where organization_id=$1",
      [a],
    );
    assert.equal(await claim("new-month", 500), "reserved");
    await db.exec(
      "update organizations set subscription_end_date=now()-interval '1 day'",
    );
    assert.equal(await claim("expired", 1, 1, "otp", b), "blocked");
    for (const role of ["anon", "authenticated"]) {
      const r = await db.query(
        "select has_table_privilege($1,'member_sms_units','select,insert,update') as access,has_function_privilege($1,'reserve_member_sms(uuid,text,integer,integer,text)','execute') as call",
        [role],
      );
      assert.deepEqual(r.rows[0], { access: false, call: false });
    }
  } finally {
    await db.close();
  }
});
test("Termii OTP uses N-Alert and five minutes, never sends when quota is exhausted, accepts explicit True only", async () => {
  const prior = globalThis.fetch;
  const priorEnv = process.env;
  process.env = {
    ...priorEnv,
    TERMII_API_KEY: "fixture",
    TERMII_SENDER_ID: "N-Alert",
    VERCEL_ENV: "production",
  };
  let calls = 0;
  globalThis.__reserve = "limit";
  try {
    const api = await bundle("export * from './lib/sms'", {
      "@/lib/supabase/server": `export function createAdminClient(){return {rpc:async()=>({data:globalThis.__reserve}),from:()=>{const q={update:()=>q,eq:()=>q,select:()=>q,single:async()=>({data:{position:0}})};return q}}}`,
    });
    globalThis.fetch = async (url, opts) => {
      calls++;
      const body = JSON.parse(opts.body);
      if (url.endsWith("verify"))
        return Response.json({
          verified: body.pin === "123456" ? "True" : "False",
        });
      assert.equal(body.to, "2348012345678");
      assert.equal(body.channel, "dnd");
      assert.equal(body.from, "N-Alert");
      assert.equal(body.pin_time_to_live, 5);
      return Response.json({
        pinId: "abc",
        message_id_str: "123456789012345678901234",
      });
    };
    const send = () => api.sendOTP({ org: "org", to: "08012345678" });
    assert.equal((await send()).status, 429);
    assert.equal(calls, 0);
    globalThis.__reserve = "reserved";
    assert.equal((await send()).pinId, "abc");
    assert.equal(
      (await api.verifyOTP({ pinId: "abc", pin: "123456" })).verified,
      true,
    );
    assert.equal(
      (await api.verifyOTP({ pinId: "abc", pin: "123451" })).verified,
      false,
    );
  } finally {
    globalThis.fetch = prior;
    process.env = priorEnv;
    delete globalThis.__reserve;
  }
});
test("Delivery reports require the original signed body, provider ID and accepted state", async () => {
  const prev = process.env;
  process.env = {
    ...prev,
    TERMII_WEBHOOK_SECRET: "test-secret",
    VERCEL_ENV: "production",
  };
  try {
    globalThis.__receipt = [];
    const { POST } = await bundle(
      "export {POST} from './app/api/termii/webhook/route'",
      {
        "@/lib/supabase/server": `export const createAdminClient=()=>({from:()=>{const q={update:v=>{globalThis.__receipt.push(v);return q},eq:(k,v)=>{globalThis.__receipt.push([k,v]);return q},select:async()=>({data:[{}]})};return q}})`,
      },
    );
    const id = "3017544054459083819856413";
    const report = (status, valid = true) => {
      const body = JSON.stringify({ message_id: id, status, channel: "dnd" });
      const signature = createHmac("sha512", "test-secret")
        .update(valid ? body : body + " ")
        .digest("hex");
      return POST(
        new Request("https://example.org/api/termii/webhook", {
          method: "POST",
          body,
          headers: { "x-termii-signature": signature },
        }),
      );
    };
    assert.equal((await report("DELIVERED", false)).status, 401);
    await report("Message Sent");
    assert.equal(globalThis.__receipt.length, 0);
    await report("DELIVERED");
    assert.deepEqual(globalThis.__receipt, [
      { state: "delivered" },
      ["provider_id", id],
      ["state", "accepted"],
    ]);
    await report("DND Active on Phone Number");
    assert.equal(globalThis.__receipt[3].state, "failed");
  } finally {
    process.env = prev;
    delete globalThis.__receipt;
  }
});
