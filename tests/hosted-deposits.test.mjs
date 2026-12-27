import { test } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { build } from "esbuild";
const js = await build({
  stdin: {
    contents:
      'export * from "./lib/collections/provider";export * from "./lib/collections/options"; export {POST as back} from "./app/api/collections/return/route"',
    loader: "ts",
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: "esm",
  platform: "node",
});
const { start, verify, parseKeys, approvedDestination, back } = await import(
  "data:text/javascript;base64," +
    Buffer.from(js.outputFiles[0].contents).toString("base64")
);
const ref = "CV" + "0".repeat(32),
  intent = { reference: ref, external_reference: "MNFY|1", amount: 100 };
const callback =
  "https://unity.coovantaos.com.ng/api/collections/return?scope=member&checkout=" +
  ref;
test("browser returns cannot credit wallets or redirect externally", () => {
  const res = back(
    new Request(callback + "&status=success&redirect=https://example.invalid", {
      method: "POST",
    }),
  );
  assert.equal(res.status, 303);
  assert.equal(res.headers.get("location"), "/member/wallet?checkout=" + ref);
  assert.throws(() =>
    parseKeys("flutterwave", false, { secret: "FLWSECK_TEST-example" }),
  );
  assert.throws(() => parseKeys("monnify", false, { key: "sample" }));
  assert.equal(
    approvedDestination(
      "monnify",
      false,
      "https://sandbox.sdk.monnify.com/checkout",
    ),
    false,
  );
  assert.equal(
    approvedDestination(
      "flutterwave",
      false,
      "https://checkout.flutterwave.com.example.invalid/",
    ),
    false,
  );
});
test("all three checkout integrations bind the expected reference, naira amount, status, environment and fee", async () => {
  const previous = globalThis.fetch;
  try {
    for (const environment of ["sandbox", "live"])
      for (const gateway of ["flutterwave", "monnify", "interswitch"]) {
        const c = { gateway, environment };
        const keys = {
          secret: "placeholder",
          key: "api",
          contract: "123",
          merchant: "MX001",
          item: "123",
        };
        const checkoutUrl =
          environment === "live"
            ? "https://sdk.monnify.com/checkout/1"
            : "https://sandbox.sdk.monnify.com/checkout/1";
        const success =
          gateway === "flutterwave"
            ? {
                status: "successful",
                tx_ref: ref,
                amount: 100,
                currency: "NGN",
                charged_amount: 100,
                amount_settled: 98.5,
                id: 987,
              }
            : gateway === "monnify"
              ? {
                  paymentStatus: "PAID",
                  amountPaid: "100.00",
                  settlementAmount: 98.5,
                  currency: "NGN",
                  transactionReference: "MNFY|1",
                  paymentReference: ref,
                }
              : {
                  ResponseCode: "00",
                  Amount: 10000,
                  MerchantReference: ref,
                  PaymentReference: "ISW|1",
                };
        let result = success;
        globalThis.fetch = async (url, options) => {
          assert.equal(options.redirect, "error");
          if (url.endsWith("/auth/login"))
            return Response.json({
              requestSuccessful: true,
              responseBody: { accessToken: "placeholder" },
            });
          if (
            url.endsWith("/init-transaction") ||
            url.endsWith("/v3/payments")
          ) {
            const b = JSON.parse(options.body);
            assert.equal(b.tx_ref || b.paymentReference, ref);
            return Response.json({
              status: "success",
              data: {
                link: "https://checkout.flutterwave.com/v3/hosted/pay/test",
              },
              requestSuccessful: true,
              responseBody: {
                checkoutUrl,
                paymentReference: ref,
                transactionReference: "MNFY|1",
              },
            });
          }
          if (gateway === "monnify")
            assert.ok(url.endsWith("/transactions/MNFY%7C1"));
          if (gateway === "interswitch")
            assert.ok(url.includes("amount=10000"));
          return Response.json(
            gateway === "flutterwave"
              ? { status: "success", data: result }
              : gateway === "monnify"
                ? { requestSuccessful: true, responseBody: result }
                : result,
          );
        };
        const r = await start(
          c,
          keys,
          intent,
          "test@example.invalid",
          "Test",
          callback,
        );
        if (gateway === "interswitch") {
          assert.equal(r.destination.fields.currency, "566");
          assert.equal(r.destination.fields.amount, "10000");
        }
        assert.equal(
          (await verify(c, keys, intent)).fee,
          gateway === "interswitch" ? 0 : 1.5,
        );
        for (const changes of [
          { currency: "USD", CurrencyCode: 840 },
          {
            paymentReference: "wrong",
            tx_ref: "wrong",
            MerchantReference: "wrong",
          },
          { amountPaid: "99", amount: 99, Amount: 99 },
          { status: "failed", paymentStatus: "PENDING", ResponseCode: "09" },
        ]) {
          result = { ...success, ...changes };
          await assert.rejects(verify(c, keys, intent));
        }
      }
  } finally {
    globalThis.fetch = previous;
  }
});
test("collection migration confines keys and atomically credits a verified, correctly scoped live payment once", async () => {
  const db = new PGlite();
  try {
    await db.exec(`
 create role anon;create role authenticated;create role service_role;
 create schema vault;
 create table vault.decrypted_secrets(id uuid primary key default gen_random_uuid(),decrypted_secret text);
 create function vault.create_secret(text) returns uuid language sql as 'insert into vault.decrypted_secrets(decrypted_secret)values($1)returning id';
 create table organizations(id uuid primary key);
 create table organization_admins(organization_id uuid,user_id uuid,status text);
 create table members(id uuid,organization_id uuid,status text);
 create function active_wallet_mode(uuid) returns text language sql as 'select ''live''::text';
 create table cooperative_wallets(id uuid default gen_random_uuid(),organization_id uuid unique,balance numeric,total_deposits numeric,updated_at timestamptz);
 create table member_wallets(id uuid default gen_random_uuid(),organization_id uuid,member_id uuid,balance numeric,total_deposits numeric,updated_at timestamptz,unique(member_id,organization_id));
 create table transactions(organization_id uuid,member_id uuid,wallet_id uuid,transaction_type text,amount numeric,balance_before numeric,balance_after numeric,status text,payment_method text,reference_number text,description text,metadata jsonb);
 `);
    await db.exec(
      readFileSync(
        "supabase/migrations/20261227230000_cooperative_hosted_deposits.sql",
        "utf8",
      ),
    );
    const q = async (s, args = []) => (await db.query(s, args)).rows[0];
    const org = randomUUID(),
      owner = randomUUID(),
      member = randomUUID(),
      other = randomUUID();
    await q("insert into organizations values($1),($2)", [org, other]);
    await q("insert into organization_admins values($1,$2,'active')", [
      org,
      owner,
    ]);
    await q("insert into members values($1,$2,'active')", [member, org]);
    assert.equal(
      (
        await q(
          "select has_function_privilege('authenticated','collection_credentials(uuid,uuid)','execute') as allowed",
        )
      ).allowed,
      false,
    );
    assert.equal(
      (
        await q(
          "select has_table_privilege('anon','collection_checkouts','select') as allowed",
        )
      ).allowed,
      false,
    );
    async function save(env, user = owner) {
      return (
        await q(
          "select save_collection_connection($1,$2,'monnify',$3,'{}') id",
          [org, user, env],
        )
      ).id;
    }
    await assert.rejects(save("live", member));
    const live = await save("live"),
      sandbox = await save("sandbox");
    assert.equal(
      (
        await q("select enabled from collection_connections where id=$1", [
          live,
        ])
      ).enabled,
      false,
    );
    assert.equal(
      (await q("select collection_credentials($1,$2) as k", [other, live])).k,
      null,
    );
    const create = async (connection, m) => {
      const ref = "CV" + randomUUID().replaceAll("-", "").toUpperCase();
      await q(
        "insert into collection_checkouts(organization_id,member_id,actor_id,connection_id,reference,amount)values($1,$2,$3,$4,$5,100)",
        [org, m, m || owner, connection, ref],
      );
      return ref;
    };
    const pay = async (
      r,
      id,
      connection = live,
      tenant = org,
      amount = 100,
      fee = 2,
    ) =>
      q("select settle_collection($1,$2,$3,$4,$5,$6) result", [
        tenant,
        r,
        connection,
        id,
        amount,
        fee,
      ]);
    const testRef = await create(sandbox, null);
    await pay(testRef, "one", sandbox);
    assert.equal((await q("select count(*) n from transactions")).n, 0);
    const first = await create(live, member);
    await assert.rejects(pay(first, "one", live, other));
    await assert.rejects(pay(first, "one", live, org, 101));
    await assert.rejects(pay(first, "one", live, org, 100, 100));
    await assert.rejects(pay(first, "one", sandbox));
    await pay(first, "one");
    assert.equal((await pay(first, "one")).result.replayed, true);
    await assert.rejects(pay(first, "two"));
    const coopRef = await create(live, null);
    await assert.rejects(pay(coopRef, "one"));
    await pay(coopRef, "two");
    const second = await create(live, member);
    await db.exec(
      "alter table transactions add constraint example_failure check(amount<90) not valid",
    );
    await assert.rejects(pay(second, "three"));
    assert.equal(
      (
        await q(
          "select verified_at from collection_checkouts where reference=$1",
          [second],
        )
      ).verified_at,
      null,
    );
    assert.equal(
      Number((await q("select balance from member_wallets")).balance),
      98,
    );
    assert.equal(
      Number((await q("select balance from cooperative_wallets")).balance),
      98,
    );
    assert.equal((await q("select count(*) n from transactions")).n, 2);
  } finally {
    await db.close();
  }
});
