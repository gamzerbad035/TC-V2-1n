import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { build } from "esbuild";
const root = new URL("../", import.meta.url).pathname;
async function bundle(entry) {
  const r = await build({
    entryPoints: [root + entry],
    bundle: true,
    write: false,
    platform: "node",
    format: "esm",
  });
  return import(
    "data:text/javascript;base64," +
      Buffer.from(r.outputFiles[0].text).toString("base64")
  );
}
const { columns, parseImport, validAsOf, csvText } = await bundle(
  "lib/member-import.ts",
);
const one = [
  "L01",
  "",
  "Amina",
  "Usman",
  "a@example.test",
  "08012345678",
  "42.05",
  "250",
  "",
];
const two = [
  "L02",
  "MEMABC123",
  "John",
  "Doe",
  "j@example.test",
  "08000000009",
  "",
  "",
  "500.90",
];
test("ID-free enrolment accepts only the four contact fields and optional history", () => {
  const [a] = parseImport("first_name,last_name,email,phone\nAmina,Usman,A@EXAMPLE.TEST,08012345678");
  assert.equal(a.error,"");
  assert.deepEqual(a.cells,["","",...one.slice(2,6),"","",""]);
  assert.deepEqual(parseImport(csvText([columns.slice(2),one.slice(2)]))[0].cells,["","",...one.slice(2)]);
  assert.equal(parseImport("phone,first_name,last_name,email\n08012345678,Amina,Usman,a@example.test")[0].error,"");
  assert.throws(()=>parseImport("first_name,phone,email,phone,last_name\nA,B,C,D,E"));
  assert.throws(()=>parseImport("first_name,last_name,phone\nA,B,C"));
});
test("strict template, exact money, dates, duplicates and safe CSV reports", () => {
  const read = (rows) => parseImport(csvText([columns, ...rows]));
  assert.deepEqual(
    read([one, two]).map((r) => r.error),
    ["", ""],
  );
  assert.equal(read([one])[0].cells[6], "42.05");
  assert.throws(() => parseImport("label,other\nwrong,file"));
  assert.throws(() => read(Array(251).fill(one)));
  assert.ok(read([one, one]).every((r) => r.error.includes("repeated")));
  assert.ok(
    read([one, [...two.slice(0, 5), "+2348012345678", ...two.slice(6)]]).every(
      (r) => r.error.includes("Phone"),
    ),
  );
  for (const v of ["-1", "1e2", "1.001", "12,000", "NaN", "=2+3"])
    assert.ok(read([[...one.slice(0, 6), v, "", ""]])[0].error);
  assert.ok(read([one.slice(1)])[0].error);
  assert.ok(
    !validAsOf("2025-02-29") &&
      !validAsOf("2099-01-01") &&
      validAsOf("2024-02-29"),
  );
  assert.match(csvText([["=SUM(1)"]]), /"'=SUM/);
});
test("waiting conversations alert once, even at an unchanged count", async () => {
  const { newWaitingRequest } = await bundle("lib/support-policy.ts");
  assert.equal(newWaitingRequest(null, ["old"]), undefined);
  assert.equal(newWaitingRequest(new Set(["old"]), ["old"]), undefined);
  assert.equal(newWaitingRequest(new Set(["old"]), ["next"]), "next");
  assert.equal(newWaitingRequest(new Set(["old"]), []), undefined);
});
test("private preview, isolated historical records, no balance movement, safe replay and rollback", async () => {
  const db = new PGlite();
  const id = crypto.randomUUID(),
    other = crypto.randomUUID(),
    actor = crypto.randomUUID(),
    member = crypto.randomUUID();
  const q = async (s, args = []) => (await db.query(s, args)).rows;
  const count = async (t) => (await q("select count(*)::int n from " + t))[0].n;
  try {
    for (const file of ["schema.sql", "triggers.sql"])
      await db.exec(readFileSync(root + "tests/fixtures/" + file, "utf8"));
    for (const f of readdirSync(root + "supabase/migrations").sort())
      await db.exec(readFileSync(root + "supabase/migrations/" + f, "utf8"));
    await q("insert into auth.users(id,email)values($1,'admin@example.test')", [
      actor,
    ]);
    for (const [org, label] of [
      [id, "one"],
      [other, "two"],
    ])
      await q(
        "insert into organizations(id,name,email,cooperative_id,slug,status,subscription_plan,subscription_status,subscription_end_date)values($1,'Unity',$2,$3,$4,'active','trial','trial',now()+interval '2 days')",
        [org, label + "@example.test", "COOP" + label, "unity-" + label],
      );
    await q(
      "insert into organization_admins(organization_id,user_id,email,full_name,status) values($1,$2,'admin@example.test','Test Owner','active')",
      [id, actor],
    );
    await q(
      "insert into members(id,organization_id,member_id,full_name,email,phone,status) values($1,$2,'MEMABC123','John Doe','j@example.test','08000000009','active')",
      [member, id],
    );
    await q(
      "insert into member_wallets(member_id,organization_id,balance) values($1,$2,850.62)",
      [member, id],
    );
    const balances = () =>
      q("select balance,total_deposits,total_withdrawals from member_wallets");
    const before = await balances(),
      beforeCoop = await q("select * from cooperative_wallets");
    const run = async (rows, confirm = null, org = id, day = "2025-01-01") =>
      (
        await q("select cooperative_import_records($1,$2,$3,$4,$5,$6) as r", [
          org,
          actor,
          day,
          JSON.stringify(rows.map((cells, i) => ({ cells, line: i + 2 }))),
          rows.length,
          confirm,
        ])
      )[0].r;
    assert.equal(
      (
        await q(
          "select has_function_privilege('authenticated','public.cooperative_import_records(uuid,uuid,date,jsonb,integer,integer[])','execute') as allowed",
        )
      )[0].allowed,
      false,
    );
    assert.equal(
      (
        await q(
          "select has_table_privilege('anon','public.cooperative_historical_records','select') as allowed",
        )
      )[0].allowed,
      false,
    );
    await db.exec("set role service_role");
    await assert.rejects(run([one], null, other), /import_denied/);
    const result = await run([one, two]);
    assert.deepEqual(
      result.rows.map((r) => r.action),
      ["new", "match"],
    );
    assert.equal(await count("members"), 1);
    assert.equal(await count("cooperative_record_batches"), 0);
    await assert.rejects(run([one, two], [2]), /stale_import/);
    assert.equal(await count("members"), 1);
    assert.equal(await count("cooperative_member_numbers"), 0);
    const saved = await run([one, two], [2, 3]);
    const imported=saved.rows[0].memberId;
    assert.match(imported,/^UNITY[1-9][0-9]{5}$/);
    assert.equal(saved.rows[1].memberId,"MEMABC123");
    assert.ok(saved.batch);
    assert.equal(
      (await q("select status from members where email='a@example.test'"))[0]
        .status,
      "pending",
    );
    assert.deepEqual(await balances(), before);
    assert.deepEqual(await q("select * from cooperative_wallets"), beforeCoop);
    for (const table of [
      "loans",
      "contributions",
      "savings_contributions",
      "savings_program_transactions",
    ])
      assert.equal(await count(table), 0);
    assert.equal(await count("cooperative_historical_records"), 2);
    assert.deepEqual(
      await q(
        "select savings_ngn::text, outstanding_loan_ngn::text from cooperative_historical_records order by line",
      ),
      [
        { savings_ngn: "42.05", outstanding_loan_ngn: null },
        { savings_ngn: null, outstanding_loan_ngn: "500.90" },
      ],
    );
    await assert.rejects(run([one, two], [2, 3]), /stale_import/);
    assert.equal(await count("cooperative_record_batches"), 1);
    assert.ok((await run([one, two])).rows.every((r) => r.error));
    assert.ok(
      (
        await run(
          [[...two.slice(0, 4), "different@example.test", ...two.slice(5)]],
          null,
          id,
          "2025-02-01",
        )
      ).rows[0].error,
    );
    assert.equal(
      (await run([two], null, id, "2025-02-01")).rows[0].action,
      "match",
    );
    const noId = ["","","Ada","Bello","ada@example.test","08012345670","","",""];
    assert.equal((await run([noId])).rows[0].memberId,null);
    const assigned=(await run([noId], [2])).rows[0].memberId;
    assert.match(assigned,/^UNITY[1-9][0-9]{5}$/);
    assert.notEqual(assigned,imported);
    assert.ok((await run([noId])).rows[0].error);
    assert.equal((await run([["",assigned,...noId.slice(2)]], [2],id,"2025-02-01")).rows[0].memberId,assigned);
    assert.deepEqual(await balances(),before);
    const branch=crypto.randomUUID();
    await q("insert into cooperative_branches(id,organization_id,name) values($1,$2,'Kaduna')",[branch,id]);
    await assert.rejects(q("insert into cooperative_branch_members values ($1,$2,$3)",[member,other,branch]),/invalid_branch_member/);
    await q("insert into cooperative_branch_members values ($1,$2,$3)",[member,id,branch]);
    await assert.rejects(q("update cooperative_branches set active=false where id=$1",[branch]),/branch_not_empty/);
    await q("delete from cooperative_branch_members where member_id=$1",[member]);
    await q("update cooperative_branches set active=false where id=$1",[branch]);
    await assert.rejects(q("insert into cooperative_branch_members values ($1,$2,$3)",[member,id,branch]),/invalid_branch/);
    assert.equal((await q("select has_table_privilege('authenticated','public.cooperative_summary_keys','select') ok"))[0].ok,false);
    await db.exec("reset role");
    const issue = async (org, email) => (await q(
      "insert into members(organization_id,full_name,email,status) values($1,'Fixture Member',$2,'pending') returning member_id",
      [org,email],
    ))[0].member_id;
    assert.equal((await q("select cooperative_member_prefix('The Kabyte Technologies') code"))[0].code,"KABYTE");
    assert.equal((await q("select has_table_privilege('authenticated','public.cooperative_member_numbers','update') ok"))[0].ok,false);
    await q("update organizations set name='Renamed Society' where id=$1",[id]);
    assert.equal((await q("select has_table_privilege('authenticated','public.cooperative_number_reservations','insert') ok"))[0].ok,false);
    assert.equal((await q("select has_table_privilege('anon','public.cooperative_number_reservations','select') ok"))[0].ok,false);
    // Repeat the random stream to force both a rollback and a real collision.
    const seed=()=>q("select setseed(0.258)");
    await db.exec("begin");
    await seed();
    const rolledBack=await issue(id,"rollback@example.test");
    assert.match(rolledBack,/^UNITY[1-9][0-9]{5}$/);
    await db.exec("rollback");
    assert.equal(await count("cooperative_number_reservations"),2);
    await seed();
    assert.equal(await issue(id,"next@example.test"),rolledBack);
    await seed();
    const afterCollision=await issue(id,"another@example.test");
    assert.notEqual(afterCollision,rolledBack);
    await q("delete from members where organization_id=$1 and member_id=$2",[id,rolledBack]);
    await seed();
    const afterDeletion=await issue(id,"new@example.test");
    assert.ok(![rolledBack,afterCollision].includes(afterDeletion));
    assert.match(afterDeletion,/^UNITY[1-9][0-9]{5}$/);
    assert.match(await issue(other,"other@example.test"),/^UNITYA[1-9][0-9]{5}$/);
    await q("update cooperative_member_numbers set last_number=999999 where organization_id=$1",[id]);
    assert.match(await issue(id,"large@example.test"),/^UNITY[1-9][0-9]{6}$/);
    assert.equal((await q("select member_id from members where id=$1",[member]))[0].member_id,"MEMABC123");
    await q(
      "update organizations set subscription_status='expired' where id=$1",
      [id],
    );
    await assert.rejects(run([two]), /import_denied/);
    for (const [plan,cap] of [["basic_monthly",100],["standard_annual",500]]) {
      await q("update organizations set subscription_plan=$1 where id=$2",[plan,other]);
      await q("insert into members(organization_id,full_name,email,status) select $1,'Test Member',i||'@limit.example','pending' from generate_series((select count(*)::int+1 from members where organization_id=$1),$2::int)i",[other,cap]);
      await assert.rejects(issue(other,"extra@example.test"),/Member limit reached/);
    }
    await q("update organizations set subscription_plan='premium_monthly' where id=$1",[other]);
    assert.match(await issue(other,"extra@example.test"),/^UNITYA[1-9][0-9]{5}$/);
    const batch=await q("select member_id from members where organization_id=$1",[other]);
    assert.equal(batch.length,501);
    assert.equal(new Set(batch.map(m=>m.member_id)).size,501);
    for(const m of batch){
      assert.match(m.member_id,/^UNITYA[1-9][0-9]{5}$/);
      assert.ok(new Set(m.member_id.slice(-6)).size>1);
    }
  } finally {
    await db.close();
  }
});
test("only the current owner can save the reviewed file and date, excluding failed rows", async () => {
  const previous = process.env.JWT_SECRET;
  process.env.JWT_SECRET = crypto.randomUUID();
  const mock = (globalThis.__importTest = { calls: [], actor: null });
  try {
    const stubs = {
      "next/server": "export const NextResponse=Response",
      "@/lib/staff-owner":
        "export const staffOwner=async()=>globalThis.__importTest.actor",
      "@/lib/auth-actions":
        'import {createHash} from "node:crypto";export const allowAuthRequest=async()=>true, tokenHash=s=>createHash("sha256").update(s).digest("hex")',
      "@/lib/console/server": "export const recordAdminEvent=async()=>{}",
      "@/lib/supabase/server":
        'export const createAdminClient=()=>({rpc:async (n,p)=>{globalThis.__importTest.calls.push(p);return {data:{batch:p.p_confirm?"saved":null,rows:p.p_rows.map(r=>({line:r.line,error:"",action:"new"}))}}}})',
    };
    const result = await build({
      entryPoints: [root + "app/api/cooperative/record-imports/route.ts"],
      bundle: true,
      write: false,
      platform: "node",
      format: "esm",
      plugins: [
        {
          name: "mocks",
          setup(b) {
            b.onResolve({ filter: /.*/ }, ({ path }) =>
              Object.hasOwn(stubs, path)
                ? { path, namespace: "stub" }
                : undefined,
            );
            b.onLoad({ filter: /.*/, namespace: "stub" }, ({ path }) => ({
              contents: stubs[path],
            }));
          },
        },
      ],
    });
    const { POST } = await import(
      "data:text/javascript;base64," +
        Buffer.from(result.outputFiles[0].text).toString("base64")
    );
    const origin = "https://unity.coovantaos.com.ng";
    const source = {
      csv: csvText([columns, [one[0],"MEM445566",...one.slice(2)], two.slice(0, 5)]),
      asOf: "2025-01-01",
    };
    const send = (overrides = {}, from = origin) =>
      POST(
        new Request(origin + "/api/cooperative/record-imports", {
          method: "POST",
          headers: { origin: from, "content-type": "application/json" },
          body: JSON.stringify({ ...source, action: "preview", ...overrides }),
        }),
      );
    assert.equal((await send()).status, 403);
    const owner = (mock.actor = {
      userId: crypto.randomUUID(),
      organizationId: crypto.randomUUID(),
      organization: {
        subscription_status: "active",
        subscription_end_date: new Date(Date.now() + 86400000).toISOString(),
      },
    });
    assert.equal(
      (await send({}, "https://other.coovantaos.com.ng")).status,
      403,
    );
    assert.equal((await send({csv:csvText([columns,one])})).status,400);
    const preview = await send();
    assert.equal(preview.status, 200);
    const { review, rows } = await preview.json();
    assert.ok(review && rows[1].error);
    assert.equal(mock.calls[0].p_confirm, null);
    assert.equal(mock.calls[0].p_rows.length, 1);
    const confirm = { action: "confirm", review };
    for (const edit of [
      { review: null },
      { asOf: "2025-01-02" },
      { csv: source.csv.replace("42.05", "43.05") },
    ])
      assert.equal((await send({ ...confirm, ...edit })).status, 409);
    for (const key of ["userId", "organizationId"]) {
      mock.actor = { ...owner, [key]: crypto.randomUUID() };
      assert.equal((await send(confirm)).status, 409);
    }
    mock.actor = owner;
    assert.equal((await send(confirm)).status, 200);
    assert.equal(mock.calls.length, 2);
    assert.deepEqual(mock.calls[1].p_confirm, [2]);
    owner.organization.subscription_status = "expired";
    assert.equal((await send(confirm)).status, 403);
  } finally {
    delete globalThis.__importTest;
    if (previous === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previous;
  }
});

test("upgrading the allocator leaves existing member IDs, account access and balances unchanged", async () => {
  const db = new PGlite();
  const org = crypto.randomUUID();
  const row = async (sql, args = []) => (await db.query(sql, args)).rows[0];
  try {
    for (const file of ["schema.sql", "triggers.sql"])
      await db.exec(readFileSync(root + "tests/fixtures/" + file, "utf8"));
    const scripts = readdirSync(root + "supabase/migrations").sort();
    const upgrade = scripts.find(name => name.endsWith("_random_cooperative_member_numbers.sql"));
    assert.ok(upgrade);
    for (const script of scripts) {
      if (script === upgrade) break;
      await db.exec(readFileSync(root + "supabase/migrations/" + script, "utf8"));
    }
    await row("insert into organizations(id,name,email,cooperative_id,slug,status,subscription_plan,subscription_status,subscription_end_date) values($1,'Cedar Society','org@example.test','COOPCEDAR','cedar','active','trial','trial',now()+interval '2 days')",[org]);
    const issue = email => row("insert into members(organization_id,full_name,email,status) values ($1,'Sample Member',$2,'active') returning id,member_id,auth_version",[org,email]);
    const existing = await issue("original@example.test");
    assert.equal(existing.member_id, "CEDAR000001");
    await row("insert into member_wallets(member_id,organization_id,balance) values ($1,$2,100)", [existing.id,org]);
    await db.exec(readFileSync(root + "supabase/migrations/" + upgrade, "utf8"));
    await db.exec("set role service_role");
    const next = await issue("next@example.test");
    assert.match(next.member_id,/^CEDAR[1-9][0-9]{5}$/);
    assert.deepEqual(await row("select id,member_id,auth_version from members where organization_id=$1 and member_id=$2",[org,existing.member_id]), existing);
    assert.equal(Number((await row("select balance from member_wallets where member_id=$1",[existing.id])).balance),100);
    assert.equal((await row("select count(*)::int n from cooperative_number_reservations")).n,1);
  } finally {
    await db.close();
  }
});
