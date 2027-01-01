import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
const root = new URL("../", import.meta.url).pathname;
test("Complete applications enforce the live gateway, scoped manual review and vault access", async () => {
  const db = new PGlite();
  try {
    await db.exec(readFileSync(root + "tests/fixtures/schema.sql", "utf8"));
    await db.exec(readFileSync(root + "tests/fixtures/triggers.sql", "utf8"));
    for (const name of readdirSync(root + "supabase/migrations").sort())
      await db.exec(readFileSync(root + "supabase/migrations/" + name, "utf8"));
    for (const script of [
      "loan_lifecycle",
      "member_lending_identity",
      "ninja_member_identity",
      "remote_identity_and_member_accounts",
      "member_removal",
      "member_followup",
    ])
      await db.exec(readFileSync(root + "scripts/" + script + ".sql", "utf8"));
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
    await db.exec(
      "create view vault.secrets as select * from vault.decrypted_secrets;",
    );
    await db.exec(
      readFileSync(root + "scripts/complete_member_applications.sql", "utf8"),
    );
    const get = async (query, ...args) =>
      Object.values((await db.query(query, args)).rows[0])[0];
    const policy = () => get("select enrolment_status($1)", org);
    await db.query(
      "update organizations set approved_at=now(),approved_by=$1,member_registration_id='REG123456' where id=$2",
      [owner, org],
    );
    const form = {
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
    };
    const submit = (values = form, bvn = null) =>
      get(
        "select submit_membership($1,'REG123456',$2,'hash',repeat('p',120),repeat('s',110),repeat('d',110),$3)",
        org,
        values,
        bvn,
      );
    assert.equal((await policy()).ready, false);
    await assert.rejects(submit(), /Live payments/);
    const configure = (action, v = null, actor = owner) =>
      get("select set_enrolment($1,$2,$3,$4)", org, actor, action, v);
    assert.equal(await configure("managed", null, outsider), false);
    assert.equal(await configure("managed"), true);
    assert.equal((await policy()).request, "managed");
    assert.equal(await configure("bvn", false), true);
    assert.equal((await policy()).request, "managed");
    assert.equal(await configure("cancel"), true);
    await db.query(
      "insert into paystack_settings(organization_id,public_key,secret_key,is_enabled) values($1,'pk_test_example','sk_test_example',true)",
      [org],
    );
    assert.equal((await policy()).ready, false);
    await db.query(
      "update paystack_settings set public_key='pk_live_example',secret_key='sk_live_example' where organization_id=$1",
      [org],
    );
    assert.equal((await policy()).ready, true);
    await assert.rejects(submit({ ...form, occupation: "" }), /Complete all/);
    await assert.rejects(submit(form, "11111111111"), /BVN/);
    assert.equal(await configure("managed"), false);
    assert.equal(await configure("own"), false);
    await db.query(
      "update paystack_settings set managed_by_platform=true where organization_id=$1",
      [org],
    );
    assert.equal(await configure("own"), true);
    assert.equal(await configure("bvn", true), true);
    assert.equal((await policy()).request, "own");
    assert.equal((await policy()).ready, true);
    await assert.rejects(submit(), /BVN/);
    const record = await submit(form, "11111111111");
    assert.ok(record.id && record.member_id);
    await assert.rejects(
      db.query("update members set status='active' where id=$1", [record.id]),
      /manual application review/,
    );
    assert.equal(
      await get("select status from members where id=$1", record.id),
      "pending",
    );
    const view = (actor, reveal) =>
      get(
        "select open_application($1,$2,$3,$4)",
        org,
        actor,
        record.id,
        reveal,
      );
    const decide = () =>
      get(
        "select decide_membership($1,$2,$3,true,null)",
        org,
        owner,
        record.id,
      );
    await assert.rejects(view(outsider, true), /Owner required/);
    await assert.rejects(decide(), /Open and review/);
    assert.equal(
      JSON.stringify(await view(owner, false)).includes("11111111111"),
      false,
    );
    assert.equal((await view(owner, true)).bvn, "11111111111");
    await assert.rejects(decide(), /verify their email/);
    await db.query("update members set email_verified=true where id=$1", [
      record.id,
    ]);
    assert.equal(await decide(), true);
    assert.equal(await decide(), false);
    assert.equal(
      await get("select member_identity_current($1,$2)", org, record.id),
      true,
    );
    assert.equal(
      await get(
        "select balance::int from member_wallets where member_id=$1",
        record.id,
      ),
      0,
    );
    assert.equal((await view(owner, false)).selfie, null);
    const rejected = await submit(
      { ...form, email: "b@example.invalid", phone: "08000000009" },
      "22222222222",
    );
    await get(
      "select open_application($1,$2,$3,false)",
      org,
      owner,
      rejected.id,
    );
    assert.equal(
      await get(
        "select decide_membership($1,$2,$3,false,'not matched')",
        org,
        owner,
        rejected.id,
      ),
      true,
    );
    assert.equal(
      await get(
        "select count(*)::int from vault.secrets where decrypted_secret='22222222222'",
      ),
      0,
    );
    await assert.rejects(
      db.query(
        "insert into members(organization_id,full_name,email,status) values($1,'Partial','bypass@example.invalid','active')",
        [org],
      ),
      /Invite the member/,
    );
    for (const role of ["authenticated", "anon"])
      assert.equal(
        await get(
          "select has_table_privilege($1,'public.application_evidence','select')",
          role,
        ),
        false,
      );
    await db.exec(
      readFileSync(root + "scripts/verified_member_contacts.sql", "utf8"),
    );
    assert.equal((await policy()).bvn, true);
    assert.equal(await configure("bvn", false), false);
    assert.equal(
      await get(
        "select has_function_privilege('service_role','public.submit_membership(uuid,text,jsonb,text,text,text,text,text)','execute')",
      ),
      false,
    );
    assert.equal(
      await get(
        "select has_table_privilege('authenticated','public.member_contact_challenges','select')",
      ),
      false,
    );
    const next = {
      ...form,
      email: "new@example.invalid",
      phone: "08000000008",
    };
    const apply = (input = next, bvn = "33333333333") =>
      get(
        "select submit_verified_membership($1,'REG123456',$2,'hash',repeat('p',110),repeat('a',64),repeat('d',110),$3)",
        org,
        input,
        bvn,
      );
    await db.query(
      "insert into member_contact_challenges(proof,target,stage,expires_at) values(repeat('a',64),encode(sha256(convert_to($1,'UTF8')),'hex'),'verified',now()+interval '1 minute')",
      [org + ":" + next.email + ":" + next.phone],
    );
    await assert.rejects(apply(next, null), /BVN/);
    await assert.rejects(apply({ ...next, phone: form.phone }), /Verify both/);
    await assert.rejects(apply({ ...next, email: form.email }), /Verify both/);
    const fresh = await apply();
    await assert.rejects(apply(), /Verify both/);
    const shown = await get(
      "select open_application($1,$2,$3,false)",
      org,
      owner,
      fresh.id,
    );
    assert.ok(
      shown.verified &&
        shown.phoneVerified &&
        shown.hasBvn &&
        shown.portrait &&
        shown.document,
    );
    assert.equal(shown.selfie, null);
    assert.equal(
      await get(
        "select decide_membership($1,$2,$3,true,null)",
        org,
        owner,
        fresh.id,
      ),
      true,
    );
    assert.equal(
      await get("select member_identity_current($1,$2)", org, fresh.id),
      true,
    );
    assert.equal(
      await get("select member_identity_current($1,$2)", org, record.id),
      true,
    );
    await db.query(
      "update paystack_settings set member_accounts_enabled=true where organization_id=$1",
      [org],
    );
    const lease = "40000000-0000-4000-8000-000000000001";
    const reserve = () =>
      get(
        "select reserve_member_deposit($1,$2,encode(sha256(convert_to('sk_live_example','UTF8')),'hex'),$3)",
        org,
        fresh.id,
        lease,
      );
    assert.equal((await reserve()).email, next.email);
    await db.query(
      "update member_deposit_accounts set lease=null,lease_until=null,deposit_email='verified@example.invalid' where member_id=$1",
      [fresh.id],
    );
    assert.equal((await reserve()).email, "verified@example.invalid");
    assert.equal(
      await get("select email from members where id=$1", fresh.id),
      next.email,
    );
    const bank = (allowed, customer = "CUS_test", tenant = org) =>
      get(
        "select member_bank_validation($1,$2,$3,$4,$5)",
        tenant,
        fresh.id,
        lease,
        customer,
        allowed,
      );
    assert.equal(await bank(true), null);
    await db.query(
      "update member_deposit_accounts set customer_code='CUS_test',request_stage='validation' where member_id=$1",
      [fresh.id],
    );
    assert.equal(await bank(false), null);
    assert.equal(await bank(true, "CUS_another"), null);
    assert.equal(await bank(true, "CUS_test", other), null);
    assert.deepEqual(await bank(true), {
      bank_code: next.bank_code,
      account_number: next.bank_account_number,
      bvn: "33333333333",
    });
    assert.equal(await bank(true), null);
    assert.equal(
      await get(
        "select has_function_privilege('authenticated','public.member_bank_validation(uuid,uuid,uuid,text,boolean)','execute')",
      ),
      false,
    );
  } finally {
    await db.close();
  }
});
