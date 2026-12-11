import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
test("POS checkout reserves without activating and retains a late payment when its address is claimed", async () => {
  const db = new PGlite();
  try {
    for (const f of [
      "tests/fixtures/schema.sql",
      "tests/fixtures/triggers.sql",
      ...readdirSync("supabase/migrations")
        .sort()
        .map((f) => "supabase/migrations/" + f),
    ])
      await db.exec(readFileSync(f, "utf8"));
    const id = crypto.randomUUID(),
      other = crypto.randomUUID();
    await db.query("insert into auth.users(id) values($1),($2)", [id, other]);
    const prepare = (owner, slug) =>
      db.query(
        "select (public.prepare_pos_order($1,'Store','a@example.invalid',$2,'growth',true)).*",
        [owner, slug],
      );
    const claim = () =>
      db.query(
        "select (public.claim_paid_pos_portal($1)).portal_subdomain as slug",
        [id],
      );
    const order = (await prepare(id, "store-test")).rows[0];
    assert.equal(order.amount, 12000000);
    assert.equal(
      (await prepare(id, "store-test")).rows[0].reference,
      order.reference,
    );
    await assert.rejects(claim);
    await assert.rejects(prepare(other, "store-test"));
    await db.exec(
      "update private.pos_address_holds set expires_at=now()-interval '1 minute'",
    );
    await prepare(other, "store-test");
    await db.query(
      "update public.pos_signup_orders set paid_at=now() where owner_id=$1",
      [id],
    );
    await assert.rejects(claim);
    const revised = (await prepare(id, "store-recovered")).rows[0];
    assert.equal(revised.reference, order.reference);
    assert.equal((await claim()).rows[0].slug, "store-recovered");
    assert.equal((await claim()).rows[0].slug, "store-recovered");
  } finally {
    await db.close();
  }
});
