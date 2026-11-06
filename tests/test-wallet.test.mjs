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

test("verified test deposits credit a separate net balance once, reject forged ownership/replays, and never alter live balances", async () => {
  const db = new PGlite();
  try {
    await db.exec(readFileSync(root + "tests/fixtures/schema.sql", "utf8"));
    for (const name of [
      "20261018175729_cooperative_wallet_integrity.sql",
      "20261019085016_cooperative_receiving_accounts.sql",
    ])
      await db.exec(readFileSync(root + "supabase/migrations/" + name, "utf8"));
    const migration = readdirSync(root + "supabase/migrations").find((f) =>
      f.endsWith("_visible_test_wallets.sql"),
    );
    await db.exec(
      readFileSync(root + "supabase/migrations/" + migration, "utf8"),
    );
    const modeMigration = readdirSync(root + "supabase/migrations").find((f) =>
      f.endsWith("_active_mode_wallet_operations.sql"),
    );
    await db.exec(
      readFileSync(root + "supabase/migrations/" + modeMigration, "utf8"),
    );
    const org = crypto.randomUUID(),
      other = crypto.randomUUID(),
      member = crypto.randomUUID(),
      actor = crypto.randomUUID(),
      intent = crypto.randomUUID(),
      memberIntent = crypto.randomUUID();
    for (const id of [org, other])
      await db.query(
        "insert into organizations(id,name,email,cooperative_id,slug,status,subscription_plan,subscription_status)values($1::uuid,'Test',$1::uuid::text,$1::uuid::text,$1::uuid::text,'active','standard_annual','active')",
        [id],
      );
    await db.query(
      "insert into members(id,organization_id,member_id,email,full_name,status)values($1,$2,'MEMTEST','member@example.invalid','Test Member','active')",
      [member, org],
    );
    await db.query(
      "insert into cooperative_wallets(organization_id,balance)values($1,20)",
      [org],
    );
    await db.query(
      "insert into member_wallets(member_id,organization_id,balance)values($1,$2,30)",
      [member, org],
    );
    await db.query(
      "insert into cooperative_payment_intents(id,organization_id,created_by,amount,reference)values($1,$2,$3,100,'TCDEP-test')",
      [intent, org, actor],
    );
    await db.query(
      "insert into member_payment_intents(id,organization_id,member_id,amount,reference)values($1,$2,$3,200,'TCM-test')",
      [memberIntent, org, member],
    );
    const credit = (o = org, amount = 100, provider = "provider-test") =>
      db.query(
        "select record_test_checkout($1,$2,null,'TCDEP-test',$3,$4,2) result",
        [o, intent, provider, amount],
      );
    await assert.rejects(credit(other), /intent mismatch/);
    await assert.rejects(credit(org, 101), /intent mismatch/);
    let r = (await credit()).rows[0].result;
    assert.equal(r.newTestBalance, 98);
    assert.equal(r.test, true);
    assert.equal(r.replayed, false);
    r = (await credit()).rows[0].result;
    assert.equal(r.replayed, true);
    assert.equal(r.newTestBalance, 98);
    await assert.rejects(credit(org, 100, "wrong-provider"), /replay mismatch/);
    await db.query(
      "select record_test_checkout($1,$2,$3,'TCM-test','member-provider',200,3)",
      [org, memberIntent, member],
    );
    assert.equal(
      (await db.query("select test_wallet_summary($1,null) result", [org]))
        .rows[0].result.balance,
      98,
    );
    assert.equal(
      (
        await db.query("select test_wallet_summary($1,$2) result", [
          org,
          member,
        ])
      ).rows[0].result.balance,
      197,
    );
    assert.equal(
      (
        await db.query(
          "select balance from cooperative_wallets where organization_id=$1",
          [org],
        )
      ).rows[0].balance,
      "20.00",
    );
    assert.equal(
      (
        await db.query(
          "select balance from member_wallets where member_id=$1",
          [member],
        )
      ).rows[0].balance,
      "30.00",
    );
    assert.equal(
      (await db.query("select count(*) from test_wallet_entries")).rows[0]
        .count,
      2,
    );
    const op = crypto.randomUUID();
    const transfer = () =>
      db.query(
        "select test_cooperative_operation($1,$2,$3,'transfer',40,$4,'MOVE-1','Member transfer') result",
        [op, org, actor, member],
      );
    await transfer();
    assert.equal((await transfer()).rows[0].result.replayed, true);
    assert.equal(
      (await db.query("select test_wallet_summary($1,null) result", [org]))
        .rows[0].result.balance,
      58,
    );
    assert.equal(
      (
        await db.query("select test_wallet_summary($1,$2) result", [
          org,
          member,
        ])
      ).rows[0].result.balance,
      237,
    );
    await assert.rejects(
      db.query(
        "select test_cooperative_operation($1,$2,$3,'transfer',99,$4,'MOVE-2','Too much')",
        [crypto.randomUUID(), org, actor, member],
      ),
      /Insufficient/,
    );
    const payout = crypto.randomUUID();
    await db.query(
      "select test_cooperative_operation($1,$2,$3,'payout',10,null,'PAYOUT-1','Withdrawal')",
      [payout, org, actor],
    );
    assert.equal(
      (await db.query("select test_wallet_summary($1,null) result", [org]))
        .rows[0].result.balance,
      48,
    );
    await db.query("select settle_test_cooperative_payout($1,$2,'failed')", [
      payout,
      org,
    ]);
    await db.query("select settle_test_cooperative_payout($1,$2,'failed')", [
      payout,
      org,
    ]);
    assert.equal(
      (await db.query("select test_wallet_summary($1,null) result", [org]))
        .rows[0].result.balance,
      58,
    );
    const paid = crypto.randomUUID();
    await db.query(
      "select test_cooperative_operation($1,$2,$3,'payout',5,null,'PAYOUT-2','Withdrawal')",
      [paid, org, actor],
    );
    await db.query("select settle_test_cooperative_payout($1,$2,'completed')", [
      paid,
      org,
    ]);
    const summary = (
      await db.query("select test_wallet_summary($1,null) result", [org])
    ).rows[0].result;
    assert.equal(summary.balance, 53);
    assert.equal(summary.total_withdrawals, 5);
    assert.equal(summary.member_wallet_funds, 237);
    assert.equal(
      (
        await db.query(
          "select balance from cooperative_wallets where organization_id=$1",
          [org],
        )
      ).rows[0].balance,
      "20.00",
    );
    await db.exec("set role authenticated");
    await assert.rejects(
      db.query("select * from test_wallet_entries"),
      /permission denied/,
    );
    await assert.rejects(
      db.query("select test_wallet_summary($1,null)", [org]),
      /permission denied/,
    );
    await db.exec("reset role");
  } finally {
    await db.close();
  }
});
