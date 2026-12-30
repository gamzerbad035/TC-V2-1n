import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { build } from "esbuild";
import { createHmac } from "node:crypto";
const root = new URL("../", import.meta.url).pathname;
async function source(entry, mocks = {}) {
  const b = await build({
    stdin: { contents: entry, loader: "ts", resolveDir: root },
    bundle: true,
    write: false,
    platform: "node",
    format: "esm",
    tsconfig: root + "tsconfig.json",
    plugins: [
      {
        name: "mocks",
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
  return import(
    "data:text/javascript;base64," +
      Buffer.from(b.outputFiles[0].text).toString("base64")
  );
}
test("bank receipts hold unallocated funds, credit net once, isolate tenants and test mode, and roll back failed ledger writes", async () => {
  const db = new PGlite();
  try {
    await db.exec(readFileSync(root + "tests/fixtures/schema.sql", "utf8"));
    for (const f of [
      "20261018175729_cooperative_wallet_integrity.sql",
      "20261019085016_cooperative_receiving_accounts.sql",
    ])
      await db.exec(readFileSync(root + "supabase/migrations/" + f, "utf8"));
    const org = crypto.randomUUID(),
      other = crypto.randomUUID(),
      member = crypto.randomUUID(),
      outsider = crypto.randomUUID(),
      actor = crypto.randomUUID();
    for (const id of [org, other])
      await db.query(
        "insert into organizations(id,name,email,cooperative_id,slug,status,subscription_plan,subscription_status) values($1::uuid,'Test','test@example.invalid',$1::uuid::text,$1::uuid::text,'active','standard_monthly','active')",
        [id],
      );
    for (const [id, o] of [
      [member, org],
      [outsider, other],
    ])
      await db.query(
        "insert into members(id,organization_id,member_id,full_name,email,status) values($1::uuid,$2,$1::uuid::text,'Test member','member@example.invalid','active')",
        [id, o],
      );
    const account = (
      await db.query(
        "insert into cooperative_receiving_accounts(organization_id,key_fingerprint,mode,status,account_number)values($1,'fixture-key','live','active','1234567890')returning id",
        [org],
      )
    ).rows[0].id;
    async function record(ref, mode = "live", target = null, acc = account) {
      return (
        await db.query(
          "select record_paystack_receipt($1,$2,$3,$4,$5,100,2,$6)id",
          [org, acc, ref, ref + "-provider", mode, target],
        )
      ).rows[0].id;
    }
    async function allocate(id, tenant = org, m = member) {
      return (
        await db.query(
          "select allocate_paystack_receipt($1,$2,$3,$4,$5)result",
          [
            id,
            tenant,
            m,
            actor,
            "Member identity confirmed from bank reference",
          ],
        )
      ).rows[0].result;
    }
    const id = await record("bank-1");
    assert.equal(await record("bank-1"), id);
    assert.equal(
      (await db.query("select count(*)::int n from member_wallets")).rows[0].n,
      0,
    );
    await assert.rejects(allocate(id, other, outsider), /Receipt not found/);
    await assert.rejects(
      allocate(id, org, outsider),
      /Active member not found/,
    );
    assert.equal((await allocate(id)).replayed, false);
    assert.equal((await allocate(id)).replayed, true);
    assert.equal(
      (
        await db.query(
          "select balance from member_wallets where member_id=$1",
          [member],
        )
      ).rows[0].balance,
      "98.00",
    );
    assert.equal(
      (
        await db.query(
          "select count(*)::int n from transactions where reference_number=$1",
          ["bank-1"],
        )
      ).rows[0].n,
      1,
    );
    await assert.rejects(allocate(id, org, null), /already allocated/);
    const op = await record("bank-operating");
    await allocate(op, org, null);
    assert.equal(
      (
        await db.query(
          "select balance from cooperative_wallets where organization_id=$1",
          [org],
        )
      ).rows[0].balance,
      "98.00",
    );
    await assert.rejects(
      db.query(
        "select record_paystack_receipt($1,$2,'bank-1','bank-1-provider','live',999,2,null)",
        [org, account],
      ),
      /identity mismatch/,
    );
    const testid = await record("test-deposit", "test", member, null);
    await assert.rejects(allocate(testid), /Test receipts/);
    assert.equal(
      (
        await db.query(
          "select balance from member_wallets where member_id=$1",
          [member],
        )
      ).rows[0].balance,
      "98.00",
    );
    const failure = await record("bank-failure");
    await db.exec(
      "create function reject_receipt_ledger() returns trigger language plpgsql as $$begin raise exception 'forced ledger failure';end$$;create trigger reject_receipt_ledger before insert on transactions for each row execute function reject_receipt_ledger();",
    );
    await assert.rejects(allocate(failure), /forced ledger failure/);
    assert.equal(
      (
        await db.query(
          "select status from paystack_bank_receipts where id=$1",
          [failure],
        )
      ).rows[0].status,
      "unallocated",
    );
    assert.equal(
      (
        await db.query(
          "select balance from member_wallets where member_id=$1",
          [member],
        )
      ).rows[0].balance,
      "98.00",
    );
    await db.exec("drop trigger reject_receipt_ledger on transactions");
    await db.exec("set role anon");
    await assert.rejects(
      db.query("select * from cooperative_receiving_accounts"),
      /permission denied/,
    );
    await assert.rejects(
      db.query("select * from paystack_bank_receipts"),
      /permission denied/,
    );
    await db.exec("reset role");
  } finally {
    await db.close();
  }
});
test("separate test and live claims preserve history, reject stale keys and lock a live merchant", async () => {
  const db = new PGlite();
  try {
    for (const path of ["tests/fixtures/schema.sql",
      "supabase/migrations/20261019085016_cooperative_receiving_accounts.sql",
      "supabase/migrations/20261230062000_separate_receiving_modes.sql"])
      await db.exec(readFileSync(root + path, "utf8"));
    const org = crypto.randomUUID();
    await db.query("insert into organizations(id,name,email,cooperative_id,slug)values(test("generation claims::uuid,'Test','test@example.invalid',test("generation claims::uuid::text,test("generation claims::uuid::text)",[org]);
    await db.query("insert into paystack_settings(organization_id,public_key,secret_key,is_enabled) values(test("generation claims,'pk_test_x','sk_test_x',true)",[org]);
    const claim = async mode => (await db.query(
      "select claim_cooperative_receiving_account(test("generation claims,encode(sha256(convert_to($2,'UTF8')),'hex'),$3,$4) a",
      [org,"sk_"+mode+"_x",mode,crypto.randomUUID()])).rows[0].a;
    const change = mode => db.query("update paystack_settings set public_key=test("generation claims, secret_key=$2 where organization_id=$3",
      ["pk_"+mode+"_x","sk_"+mode+"_x",org]);
    const first = await claim("test");
    await assert.rejects(change("live"),/reserved/);
    await db.query("update cooperative_receiving_accounts set lease_id=null,lease_until=null,customer_code='existing' where id=test("generation claims",[first.id]);
    await change("live");
    await assert.rejects(claim("test"),/Connection changed/);
    await change("test");
    await change("live");
    const live = await claim("live");
    assert.notEqual(live.id,first.id);
    assert.equal(live.customer_code,null);
    await assert.rejects(claim("live"),/in progress/);
    await db.query("update cooperative_receiving_accounts set lease_id=null,lease_until=null,status='active' where id=test("generation claims",[live.id]);
    assert.equal((await claim("live")).id,live.id);
    await assert.rejects(change("test"),/reserved/);
    assert.equal((await db.query("select customer_code from cooperative_receiving_accounts where id=test("generation claims",[first.id])).rows[0].customer_code,"existing");
  } finally { await db.close(); }
});

test("member bank details fail closed on missing, disabled or mismatched Paystack accounts",async t=>{
  const state = globalThis.__bankState = { enabled:true };
  t.after(()=>delete globalThis.__bankState);
  const { currentReceivingAccount, keyFingerprint } = await source(
    'export { currentReceivingAccount, keyFingerprint } from "./lib/cooperative-receiving-account"',{
    "@/lib/cooperative-wallet": "export const provider=()=>{},paymentSettings=()=>{},findPaystackCustomer=()=>{}",
    "@/lib/supabase/server": `export function createAdminClient(){return {from(table){
      const s=globalThis.__bankState,filters={};
      const q={select:()=>q,eq:(k,v)=>{filters[k]=v;return q},maybeSingle:async()=>{
        if(filters.organization_id!=="org")throw Error("Missing tenant");
        if(table==="paystack_settings")return {data:{is_enabled:s.enabled,secret_key:"sk_live_fixture"}};
        if(filters.mode!=="live")throw Error("Missing mode");
        return {data:s.row};
      }};return q;
    }}}`
  });
  const read=()=>currentReceivingAccount("org");
  assert.equal((await read()).setup,"not_started");
  state.row={mode:"live",status:"active",account_number:"0123456789",key_fingerprint:"wrong"};
  assert.equal((await read()).account,null);
  state.row.key_fingerprint=keyFingerprint("sk_live_fixture");
  assert.equal((await read()).account.account_number,"0123456789");
  assert.equal((await read()).account.key_fingerprint,undefined);
  state.enabled=false;
  assert.equal((await read()).account,null);
});

test("generation claims prevent concurrent duplicate requests and merchant sharing", async () => {
  const db = new PGlite();
  try {
    await db.exec(readFileSync(root + "tests/fixtures/schema.sql", "utf8"));
    await db.exec(
      readFileSync(
        root +
          "supabase/migrations/20261019085016_cooperative_receiving_accounts.sql",
        "utf8",
      ),
    );
    const org = crypto.randomUUID(),
      other = crypto.randomUUID();
    for (const id of [org, other])
      await db.query(
        "insert into organizations(id,name,email,cooperative_id,slug)values($1::uuid,'Test','test@example.invalid',$1::uuid::text,$1::uuid::text)",
        [id],
      );
    const claim = (o, key = "key") =>
      db.query("select claim_cooperative_receiving_account($1,$2,'live',$3)", [
        o,
        key,
        crypto.randomUUID(),
      ]);
    await claim(org);
    await assert.rejects(claim(org), /in progress/);
    await assert.rejects(claim(other), /duplicate key/);
    await assert.rejects(claim(org, "new-key"), /integration changed/);
    await db.query(
      "update cooperative_receiving_accounts set status='active' where organization_id=$1",
      [org],
    );
    assert.equal(
      (await claim(org)).rows[0].claim_cooperative_receiving_account.status,
      "active",
    );
  } finally {
    await db.close();
  }
});
test("webhook checks authentic signature, NGN, successful transfer, fees, mode, receiver and customer", async () => {
  const { validPaystackSignature, checkedBankPayment } = await source(
    "export {validPaystackSignature,checkedBankPayment} from './lib/paystack-bank-webhook'",
    {
      "@/lib/supabase/server":
        'export function createAdminClient(){throw Error("not needed")}',
      "next/server": "export const NextResponse={json:Response.json}",
      "@/lib/cooperative-wallet":
        "export const provider=()=>{};export const paymentSettings=()=>{};export const findPaystackCustomer=()=>{}",
    },
  );
  const raw = '{"event":"charge.success"}',
    key = "test-signature-key",
    signature = createHmac("sha512", key).update(raw).digest("hex");
  assert.equal(validPaystackSignature(raw, signature, key), true);
  assert.equal(validPaystackSignature(raw + " ", signature, key), false);
  assert.equal(validPaystackSignature(raw, "bad", key), false);
  const d = {
    status: "success",
    domain: "live",
    currency: "NGN",
    channel: "dedicated_nuban",
    id: 1,
    reference: "ref",
    amount: 10000,
    fees: 200,
    customer: { customer_code: "CUS_fixture" },
    authorization: { receiver_bank_account_number: "1234567890" },
  };
  assert.equal(checkedBankPayment(d, "live").amount, 100);
  for (const bad of [
    { status: "pending" },
    { domain: "test" },
    { currency: "USD" },
    { amount: -1 },
    { amount: 1.5 },
    { fees: 10001 },
    { fees: null },
    { customer: {} },
    { authorization: {} },
  ])
    assert.throws(() => checkedBankPayment({ ...d, ...bad }, "live"));
});

test("Cooperative ID login keeps administrator email server-side, rejects wrong owner and inactive organizations, and requires MFA when enrolled", async () => {
  const state = {
    org: {
      id: "org",
      name: "Cooperative",
      status: "active",
      subscription_status: "active",
      subscription_end_date: "2099-01-01",
    },
    owners: [{ user_id: "primary", is_primary: true }],
    authenticated: "primary",
    ready: true,
    grant: null,
    credentials: null,
    rate: true,
  };
  globalThis.__coopLogin = state;
  const { POST } = await source(
    "export {POST} from './app/api/auth/cooperative-login/route'",
    {
      "next/server": "export const NextResponse={json:Response.json}",
      "@/lib/auth-actions":
        "export const allowAuthRequest=async()=>globalThis.__coopLogin.rate",
      "@/lib/console/server": "export const recordAdminEvent=async()=>{}",
      "@/lib/cooperative-access": `export const cooperativeMfaSatisfied=async()=>globalThis.__coopLogin.ready;export const issueCooperativeLogin=async(u,o)=>{globalThis.__coopLogin.grant={u,o}}`,
      "@/lib/supabase/server": `export function createAdminClient(){const s=globalThis.__coopLogin;return {from(table){const q={select(){return q},eq(){return q},order(){return q},limit(){return q},maybeSingle:async()=>({data:s.org}),then(resolve){resolve({data:s.owners})}};return q},auth:{admin:{getUserById:async()=>({data:{user:{email:'private-admin@example.invalid'}}})}}}};export async function createClient(){const s=globalThis.__coopLogin;return {auth:{signOut:async()=>{},signInWithPassword:async(c)=>{s.credentials=c;return {data:{user:s.authenticated?{id:s.authenticated,email:'private-admin@example.invalid',email_confirmed_at:'2026-01-01'}:null,session:{access_token:'fixture'}},error:s.authenticated?null:{message:'invalid'}}}}}}`,
    },
  );
  const request = (body = { cooperativeId: "COOP123", password: "correct" }) =>
    new Request("http://localhost/api/auth/cooperative-login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  let r = await POST(request());
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { redirectTo: "/auth/cooperative" });
  assert.equal(state.credentials.email, "private-admin@example.invalid");
  assert.deepEqual(state.grant, { u: "primary", o: "org" });
  state.ready = false;
  r = await POST(request());
  assert.equal((await r.json()).redirectTo, "/auth/mfa");
  state.authenticated = "other-owner";
  state.grant = null;
  r = await POST(request());
  assert.equal(r.status, 401);
  assert.equal(state.grant, null);
  assert.doesNotMatch(await r.text(), /private-admin/);
  state.authenticated = "primary";
  state.org.status = "pending";
  assert.equal((await POST(request())).status, 403);
  state.rate = false;
  assert.equal((await POST(request())).status, 429);
  assert.equal(
    (
      await POST(
        request({
          email: "private-admin@example.invalid",
          password: "correct",
        }),
      )
    ).status,
    400,
  );
  delete globalThis.__coopLogin;
});

test("receiving-account generation requests real provider details, uses test-bank only for tests, and recovers an existing provider account on retry", async () => {
  const state = {
    row: { id: "account-id", status: "pending", customer_code: null },
    calls: [],
    saved: [],
    key: "sk_test_fixture",
    accounts: [],
  };
  globalThis.__dva = state;
  const mocks = {
    "@/lib/supabase/server": `export function createAdminClient(){const s=globalThis.__dva;return {rpc:async()=>({data:s.row}),from(){let values;const q={update(v){values=v;return q},eq(){return q},select(){return q},single:async()=>{s.saved.push(values);return {data:{id:'account-id'}}},then(resolve){s.saved.push(values);resolve({error:null})}};return q}}}`,
    "@/lib/cooperative-wallet": `export const findPaystackCustomer=async()=>null;export const paymentSettings=async()=>({secret_key:globalThis.__dva.key});export async function provider(path,key,body){const s=globalThis.__dva;s.calls.push({path,key,body});if(path==='customer'||path.startsWith('customer/'))return {id:123,customer_code:'CUS_fixture',metadata:{trustcoop_cooperative_id:'org',trustcoop_account_purpose:'cooperative_receiving'}};if(path.startsWith('dedicated_account?'))return s.accounts;return {id:987,active:true,assigned:true,currency:'NGN',account_number:'1234567890',account_name:'Provider approved name',bank:{name:'Provider bank'},customer:{customer_code:'CUS_fixture'}}}`,
  };
  const { generateReceivingAccount, accountProfile } = await source(
    "export {generateReceivingAccount,accountProfile} from './lib/cooperative-receiving-account'",
    mocks,
  );
  const profile = {
    first_name: "Valid",
    last_name: "Contact",
    email: "contact@example.invalid",
    phone: "+2348000000000",
    consent: true,
  };
  assert.equal(
    accountProfile.safeParse({ ...profile, consent: false }).success,
    false,
  );
  let a = await generateReceivingAccount("org", profile);
  assert.equal(a.account_name, "Provider approved name");
  assert.equal(a.mode, "test");
  assert.equal(
    state.calls.find((c) => c.path === "dedicated_account").body.preferred_bank,
    "test-bank",
  );
  state.row.customer_code = "CUS_fixture";
  state.key = "sk_live_fixture";
  state.calls = [];
  state.accounts = [
    {
      id: 987,
      active: true,
      assigned: true,
      currency: "NGN",
      account_number: "1234567890",
      account_name: "Provider approved name",
      bank: { name: "Provider bank" },
      customer: { customer_code: "CUS_fixture" },
    },
  ];
  a = await generateReceivingAccount("org", profile);
  assert.equal(a.mode, "live");
  assert.equal(
    state.calls.some(
      (c) => c.path === "customer" || c.path === "dedicated_account",
    ),
    false,
  );
  state.row.status = "active";
  state.row.mode = "live";
  state.row.account_number = "1234567890";
  state.calls = [];
  await generateReceivingAccount("org", profile);
  assert.equal(state.calls.length, 0);
  delete globalThis.__dva;
});

test("member checkout settlement requires the saved owner, amount, currency and mode and isolates test credits from live payments", async () => {
  const state = {
    intent: {
      id: "intent",
      member_id: "member-a",
      organization_id: "org",
      amount: 100,
    },
    calls: [],
  };
  globalThis.__checkout = state;
  const { settleVerifiedCheckout } = await source(
    "export {settleVerifiedCheckout} from './lib/paystack-checkout-settlement'",
    {
      "@/lib/supabase/server": `export function createAdminClient(){const s=globalThis.__checkout;const q={select(){return q},eq(){return q},maybeSingle:async()=>({data:s.intent})};return {from:()=>q,rpc:async(n,a)=>{s.calls.push(a);return {data:'receipt'}}}}`,
    },
  );
  const valid = {
    id: 1,
    status: "success",
    reference: "TCM-fixture",
    domain: "live",
    currency: "NGN",
    amount: 10000,
    fees: 100,
    metadata: {
      payment_type: "member_wallet",
      member_id: "member-a",
      organization_id: "org",
      intent_id: "intent",
    },
  };
  for (const bad of [
    { metadata: { ...valid.metadata, member_id: "member-b" } },
    { metadata: { ...valid.metadata, organization_id: "other" } },
    { currency: "USD" },
    { amount: 10001 },
    { fees: -1 },
    { status: "pending" },
    { domain: "test" },
  ])
    await assert.rejects(
      settleVerifiedCheckout({ ...valid, ...bad }, "org", "live"),
    );
  assert.equal(state.calls.length, 0);
  await settleVerifiedCheckout({ ...valid, domain: "test" }, "org", "test");
  assert.equal(state.calls.length, 1);
  assert.equal(state.calls[0].p_intent, "intent");
  await settleVerifiedCheckout(valid, "org", "live");
  assert.equal(state.calls[1].p_member, "member-a");
  assert.equal(state.calls[1].p_amount, 100);
  assert.equal(state.calls[1].p_fee, 1);
  delete globalThis.__checkout;
});

test("customer lookup creates only after an explicit missing customer and fails closed on provider/authentication errors", async () => {
  const { findPaystackCustomer } = await source(
    'export {findPaystackCustomer} from "./lib/cooperative-wallet";',
    {
      "@/lib/supabase/server":
        'export function createAdminClient(){throw Error("No database access expected")}',
    },
  );
  const original = globalThis.fetch;
  try {
    for (const status of [400, 404]) {
      globalThis.fetch = async () =>
        Response.json(
          { status: false, message: "Customer specified not found" },
          { status },
        );
      assert.equal(
        await findPaystackCustomer("coop@example.invalid", "fixture"),
        null,
      );
    }
    for (const [status, message] of [
      [401, "Customer specified not found"],
      [403, "Forbidden"],
      [429, "Too many requests"],
      [500, "Unavailable"],
      [400, "Invalid email"],
    ]) {
      globalThis.fetch = async () =>
        Response.json({ status: false, message }, { status });
      await assert.rejects(
        findPaystackCustomer("coop@example.invalid", "fixture"),
      );
    }
    globalThis.fetch = async () =>
      Response.json({
        status: true,
        data: { id: 1, customer_code: "CUS_existing" },
      });
    assert.equal(
      (await findPaystackCustomer("coop@example.invalid", "fixture"))
        .customer_code,
      "CUS_existing",
    );
    globalThis.fetch = async () => Response.json({ status: true, data: null });
    await assert.rejects(
      findPaystackCustomer("coop@example.invalid", "fixture"),
    );
  } finally {
    globalThis.fetch = original;
  }
});

test("account generation safely authorizes an unused checkout customer but rejects assigned or cross-tenant customers", async () => {
  const s = (globalThis.__repairDva = {
    customer: {
      id: 123,
      customer_code: "CUS_existing",
      email: "coop@example.invalid",
      metadata: {},
    },
    accounts: [],
    linked: false,
    calls: [],
  });
  const { generateReceivingAccount } = await source(
    'export {generateReceivingAccount} from "./lib/cooperative-receiving-account";',
    {
      "@/lib/supabase/server": `export function createAdminClient(){const s=globalThis.__repairDva;return {rpc:async()=>({data:{id:'account',status:'pending'}}),from(table){const q={select(){return q},update(){return q},eq(){return q},neq(){return q},limit(){return q},async maybeSingle(){return {data:s.linked&&table==='members'?{id:'linked-member'}:null}},async single(){return {data:{id:'account'}}},then(resolve){resolve({error:null})}};return q}}}`,
      "@/lib/cooperative-wallet": `export async function paymentSettings(){return {secret_key:'sk_test_fixture'}}export async function findPaystackCustomer(){return globalThis.__repairDva.customer}export async function provider(path,key,body,method){const s=globalThis.__repairDva;s.calls.push({path,body,method});if(path.startsWith('dedicated_account?'))return s.accounts;if(method==='PUT')return {...s.customer,metadata:body.metadata};if(path==='dedicated_account')return {id:777,active:true,assigned:true,currency:'NGN',account_number:'1234567890',account_name:'Coop',bank:{name:'Test Bank'},customer:{customer_code:'CUS_existing'}};throw Error('Unexpected customer creation')}`,
    },
  );
  const input = {
    first_name: "Coop",
    last_name: "Owner",
    email: "coop@example.invalid",
    phone: "+2348012345678",
    consent: true,
  };
  let account = await generateReceivingAccount("org", input);
  assert.equal(account.account_number, "1234567890");
  assert.equal(
    s.calls.find((c) => c.method === "PUT").body.metadata
      .trustcoop_cooperative_id,
    "org",
  );
  const cases = [
    () => {
      s.customer.metadata = { trustcoop_cooperative_id: "other" };
    },
    () => {
      s.customer.metadata = { member_id: "other-member" };
    },
    () => {
      s.accounts = [
        {
          active: true,
          currency: "NGN",
          customer: { customer_code: "CUS_existing" },
        },
      ];
    },
    () => {
      s.linked = true;
    },
    () => {
      s.accounts = null;
    },
  ];
  for (const setup of cases) {
    s.customer.metadata = {};
    s.accounts = [];
    s.linked = false;
    s.calls = [];
    setup();
    await assert.rejects(generateReceivingAccount("org", input));
    assert.equal(
      s.calls.some((c) => c.method === "PUT" || c.path === "dedicated_account"),
      false,
    );
  }
  delete globalThis.__repairDva;
});
