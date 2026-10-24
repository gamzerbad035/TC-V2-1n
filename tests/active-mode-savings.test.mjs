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
test("funded test wallets can save and withdraw atomically, with owner records, mode isolation, reservations and replay protection", async () => {
  const db = new PGlite();
  try {
    await db.exec(readFileSync(root + "tests/fixtures/schema.sql", "utf8"));
    await db.exec(readFileSync(root + "tests/fixtures/triggers.sql", "utf8"));
    for (const file of readdirSync(root + "supabase/migrations").sort())
      await db.exec(readFileSync(root + "supabase/migrations/" + file, "utf8"));
    const org = crypto.randomUUID(),
      other = crypto.randomUUID(),
      member = crypto.randomUUID(),
      owner = crypto.randomUUID(),
      plan = crypto.randomUUID();
    await db.query(
      `insert into organizations(id,name,email,cooperative_id,slug,status,subscription_plan,subscription_status) values($1,'Coop','coop@example.invalid','COOP-A','coop-a','active','standard_monthly','active'),($2,'Other','other@example.invalid','COOP-B','coop-b','active','standard_monthly','active')`,
      [org, other],
    );
    await db.query(
      `insert into auth.users(id,email) values($1,'owner@example.invalid')`,
      [owner],
    );
    await db.query(
      `insert into organization_admins(organization_id,user_id,full_name,email,status) values($1,$2,'Owner','owner@example.invalid','active')`,
      [org, owner],
    );
    await db.query(
      `insert into members(id,organization_id,member_id,full_name,email,status,email_verified) values($1,$2,'MEM-A','Member','member@example.invalid','active',true)`,
      [member, org],
    );
    await db.query(
      `insert into member_wallets(member_id,organization_id,balance) values($1,$2,0)`,
      [member, org],
    );
    await db.query(
      `insert into savings_plans(id,member_id,organization_id,plan_name,target_amount,current_amount,status,lock_until_target) values($1,$2,$3,'Home savings',1000,0,'active',false)`,
      [plan, member, org],
    );
    await db.query(
      `insert into paystack_settings(organization_id,public_key,secret_key,is_enabled) values($1,'pk_test_fixture','sk_test_fixture',true)`,
      [org],
    );
    await db.query(
      `insert into test_wallet_entries(organization_id,member_id,intent_id,reference,provider_id,amount,provider_fee)values($1,$2,$3,'fixture-deposit','fixture-provider',1000,10)`,
      [org, member, crypto.randomUUID()],
    );
    const wallet = async () =>
      Number(
        (
          await db.query(
            `select test_wallet_summary($1,$2)->>'balance' balance`,
            [org, member],
          )
        ).rows[0].balance,
      );
    const move = async (
      amount,
      action = "deposit",
      key = crypto.randomUUID(),
      tenant = org,
    ) =>
      (
        await db.query("select move_member_savings($1,$2,$3,$4,$5,$6) result", [
          member,
          tenant,
          plan,
          amount,
          action,
          key,
        ])
      ).rows[0].result;
    const snapshot = async (tenant = org) =>
      (
        await db.query(
          `select member_savings_snapshot($1,null,'MEM-A',0,50) result`,
          [tenant],
        )
      ).rows[0].result;
    assert.equal(await wallet(), 990);
    const key = crypto.randomUUID();
    assert.equal((await move(400, "deposit", key)).newWalletBalance, 590);
    assert.equal((await move(400, "deposit", key)).replayed, true);
    assert.equal(await wallet(), 590);
    await assert.rejects(move(401, "deposit", key), /different details/);
    await assert.rejects(move(600), /Insufficient wallet/);
    await assert.rejects(
      move(1, "deposit", crypto.randomUUID(), other),
      /Active member not found/,
    );
    assert.equal((await snapshot()).plans[0].current_amount, 400);
    assert.equal((await snapshot(other)).plans.length, 0);
    assert.equal((await move(50, "withdraw")).newSavingsBalance, 350);
    assert.equal(await wallet(), 640);
    await db.query(
      `update savings_plans set lock_until_target=true where id=$1`,
      [plan],
    );
    await assert.rejects(move(1, "withdraw"), /locked/);
    const req = (
      await db.query(
        `select request_member_savings_release($1,$2,$3,50,'Member release request') result`,
        [member, org, plan],
      )
    ).rows[0].result.request;
    assert.equal(req.financial_mode, "test");
    await db.query(
      `select review_member_savings_release($1,$2,$3,'approve',null)`,
      [org, req.id, owner],
    );
    await db.query(
      `select review_member_savings_release($1,$2,$3,'disburse',null)`,
      [org, req.id, owner],
    );
    await db.query(
      `select review_member_savings_release($1,$2,$3,'disburse',null)`,
      [org, req.id, owner],
    );
    assert.equal(await wallet(), 690);
    const recording = crypto.randomUUID();
    const record = async (actor = owner, id = recording) =>
      db.query(
        `select record_member_savings($1,$2,$3,100,$4,$5,'Member authorized contribution') result`,
        [org, member, plan, id, actor],
      );
    await record();
    await record();
    assert.equal(await wallet(), 590);
    await assert.rejects(
      record(crypto.randomUUID(), crypto.randomUUID()),
      /owner required/,
    );
    const saved = await snapshot();
    assert.equal(saved.plans[0].current_amount, 400);
    assert.ok(
      saved.plans[0].savings_transactions.some((t) => t.recorded_by === owner),
    );
    assert.equal(
      (await db.query("select count(*)::int n from member_savings_records"))
        .rows[0].n,
      1,
    );
    await db.exec(
      `create function reject_savings_record_fixture()returns trigger language plpgsql as $$begin raise exception 'fixture record failure';end$$;create trigger reject_record before insert on member_savings_records for each row execute function reject_savings_record_fixture();`,
    );
    await assert.rejects(
      record(owner, crypto.randomUUID()),
      /fixture record failure/,
    );
    assert.equal(await wallet(), 590);
    await db.exec("drop trigger reject_record on member_savings_records");
    assert.equal(
      Number(
        (
          await db.query(
            "select balance from member_wallets where member_id=$1",
            [member],
          )
        ).rows[0].balance,
      ),
      0,
    );
    assert.equal(
      Number(
        (
          await db.query(
            "select current_amount from savings_plans where id=$1",
            [plan],
          )
        ).rows[0].current_amount,
      ),
      0,
    );
    await db.query(
      `update paystack_settings set secret_key='sk_live_fixture',public_key='pk_live_fixture' where organization_id=$1`,
      [org],
    );
    assert.equal((await snapshot()).plans[0].current_amount, 0);
    await assert.rejects(move(1), /Insufficient wallet/);
    await assert.rejects(move(400, "deposit", key), /different payment mode/);
    await db.query("update member_wallets set balance=100 where member_id=$1", [
      member,
    ]);
    await move(25);
    assert.equal((await snapshot()).plans[0].current_amount, 25);
    assert.equal(await wallet(), 590);
    for (const role of ["anon", "authenticated"]) {
      const p = (
        await db.query(
          `select has_table_privilege($1,'test_savings_movements','select') as read,has_function_privilege($1,'record_member_savings(uuid,uuid,uuid,numeric,uuid,uuid,text)','execute') as call`,
          [role],
        )
      ).rows[0];
      assert.equal(p.read, false);
      assert.equal(p.call, false);
    }
  } finally {
    await db.close();
  }
});

test("owner savings endpoints derive organization and actor from the verified session and pass stable recording references", async () => {
  const s = (globalThis.__ownerSavings = {
    actor: { organizationId: crypto.randomUUID(), userId: crypto.randomUUID() },
    calls: [],
    events: [],
    failure: false,
  });
  const { GET, POST } = await bundle(
    'export {GET,POST} from "./app/api/cooperative/member-savings/route";',
    {
      "next/server": `export const NextResponse={json:(body,init)=>Response.json(body,init)}`,
      "@/lib/staff-owner": `export async function staffOwner(){return globalThis.__ownerSavings.actor}`,
      "@/lib/member-savings-snapshot": `export async function memberSavingsSnapshot(...args){globalThis.__ownerSavings.calls.push(args);return {plans:[],total:0,hasMore:false,mode:'test'}}`,
      "@/lib/supabase/server": `export function createAdminClient(){return {async rpc(name,args){globalThis.__ownerSavings.calls.push({name,args});return globalThis.__ownerSavings.failure?{error:{code:'P0001',message:'Insufficient wallet balance'}}:{data:{success:true}}}}}`,
      "@/lib/console/server": `export async function recordAdminEvent(request,actor,event,outcome,details){globalThis.__ownerSavings.events.push({actor,event,details})}`,
      "@/lib/activity-sms": `export async function sendActivitySMS(){}`,
    },
  );
  const b = {
    memberId: crypto.randomUUID(),
    planId: crypto.randomUUID(),
    requestId: crypto.randomUUID(),
    amount: 100.25,
    reason: "Member authorized contribution",
    organizationId: "forged",
    actorId: "forged",
  };
  const request = () =>
    new Request("https://example.invalid/api/cooperative/member-savings", {
      method: "POST",
      body: JSON.stringify(b),
    });
  assert.equal((await POST(request())).status, 200);
  const call = s.calls[0];
  assert.equal(call.args.p_org, s.actor.organizationId);
  assert.equal(call.args.p_actor, s.actor.userId);
  assert.equal(call.args.p_key, b.requestId);
  assert.equal(s.events[0].event, "savings.member_contribution_recorded");
  assert.equal(
    (
      await GET(
        new Request(
          "https://example.invalid/api/cooperative/member-savings?q=MEM-A&page=2",
        ),
      )
    ).status,
    200,
  );
  assert.deepEqual(s.calls.at(-1), [
    s.actor.organizationId,
    undefined,
    "MEM-A",
    100,
    50,
  ]);
  s.failure = true;
  assert.equal((await POST(request())).status, 409);
  s.actor = null;
  assert.equal((await POST(request())).status, 403);
  delete globalThis.__ownerSavings;
});
