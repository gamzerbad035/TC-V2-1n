import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
const root = new URL("../", import.meta.url).pathname;
test("member access requires a scoped owner, history and a reason, and pending totals span all pages", async () => {
  const db = new PGlite();
  try {
    await db.exec(readFileSync(root + "tests/fixtures/schema.sql", "utf8"));
    await db.exec(readFileSync(root + "tests/fixtures/triggers.sql", "utf8"));
    for (const name of readdirSync(root + "supabase/migrations").sort())
      await db.exec(readFileSync(root + "supabase/migrations/" + name, "utf8"));
    for (const script of ["loan_lifecycle","member_lending_identity","ninja_member_identity","remote_identity_and_member_accounts","member_removal","member_followup"])
      await db.exec(readFileSync(root + "scripts/" + script + ".sql","utf8"));
    const org = "10000000-0000-4000-8000-000000000001",
      other = "10000000-0000-4000-8000-000000000002",
      owner = "20000000-0000-4000-8000-000000000001",
      outsider = "20000000-0000-4000-8000-000000000002",
      member = "30000000-0000-4000-8000-000000000001";
    await db.exec(`insert into auth.users(id,email) values('${owner}','owner@example.invalid'),('${outsider}','other@example.invalid');
   insert into organizations(id,name,email,slug,cooperative_id,status,subscription_plan,subscription_status,subscription_end_date) values('${org}','A','a@example.invalid','a','COOP-A','active','standard_monthly','active','2099-01-01'),('${other}','B','b@example.invalid','b','COOP-B','active','premium_monthly','active','2099-01-01');
   insert into organization_admins(organization_id,user_id,email,full_name,status) values('${org}','${owner}','owner@example.invalid','Owner A','active'),('${other}','${outsider}','other@example.invalid','Owner B','active');
   insert into members(id,organization_id,member_id,email,full_name,status,email_verified) values('${member}','${org}','MEM-A','member@example.invalid','Member A','active',true);
   insert into member_wallets(member_id,organization_id,balance) values('${member}','${org}',300000);
   insert into cooperative_wallets(organization_id,balance) values('${org}',1000000);`);
    const value = async (sql, args = []) =>
      Object.values((await db.query(sql, args)).rows[0])[0];
    const change = (action, actor = owner, reason = "Checked membership") =>
      value("select public.change_member_access($1,$2,$3,$4,$5)", [
        org,
        member,
        actor,
        action,
        reason,
      ]);
    assert.equal(await change("suspend", outsider), false);
    assert.equal(await change("suspend", owner, "x"), false);
    assert.equal(await change("reactivate"), false);
    await db.query("update members set status='pending' where id=$1", [member]);
    assert.equal(await change("suspend"), false);
    await db.query(
      "update members set status='suspended',approved_at=null where id=$1",
      [member],
    );
    assert.equal(await change("reactivate"), false);
    await db.query("update members set status='active' where id=$1", [member]);
    const v = await value("select auth_version from members where id=$1", [
      member,
    ]);
    assert.equal(await change("suspend"), true);
    assert.equal(await change("suspend"), false);
    assert.equal(await change("reactivate", outsider), false);
    assert.equal(await change("reactivate"), true);
    assert.equal(await change("reactivate"), false);
    assert.equal(
      await value("select auth_version from members where id=$1", [member]),
      v + 2,
    );
    assert.equal(
      await value(
        "select count(*)::int from admin_access_events where details->>'member_id'=$1 and details->>'reason'='Checked membership'",
        [member],
      ),
      2,
    );
    await db.exec(
      "alter table admin_access_events add constraint fail_audit check(event<>'member.suspend') not valid",
    );
    await assert.rejects(change("suspend"), /fail_audit/);
    assert.equal(
      await value("select status from members where id=$1", [member]),
      "active",
    );
    const w = await value("select id from member_wallets where member_id=$1", [
      member,
    ]);
    await db.query(
      "insert into transactions(organization_id,member_id,wallet_id,status,amount,transaction_type) select $1,$2,$3,case when n=1 then 'pending' else 'completed' end,5000,'deposit' from generate_series(1,21) n",
      [org, member, w],
    );
    for (const [o, m, id, total] of [
      [org, member, w, 5000],
      [other, member, w, 0],
      [org, outsider, w, 0],
      [org, member, member, 0],
    ])
      assert.equal(
        Number(
          await value("select member_pending_deposits($1,$2,$3)", [o, m, id]),
        ),
        total,
      );
    for (const fn of [
      "change_member_access(uuid,uuid,uuid,text,text)",
      "member_pending_deposits(uuid,uuid,uuid)",
    ])
      for (const role of ["anon", "authenticated", "service_role"])
        assert.equal(
          await value("select has_function_privilege($1,$2,'execute')", [
            role,
            fn,
          ]),
          role === "service_role",
        );
  } finally {
    await db.close();
  }
});
