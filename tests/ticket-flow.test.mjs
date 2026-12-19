import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { build } from "esbuild";

test("A conversation has one ticket, retries preserve closure and a later customer reply reopens it", async () => {
  const db = new PGlite();
  try {
    await db.exec(
      "create role anon; create role authenticated;create role service_role bypassrls;create table support_conversations(channel text,assigned_id uuid,assigned_name text,status text,last_message_at timestamptz);" +
        [
          "20261217121000_whatsapp_inbox",
          "20261218161000_support_officers",
          "20261219095500_email_tickets",
          "20261219150000_random_ticket_references",
        ]
          .map((m) => readFileSync("supabase/migrations/" + m + ".sql", "utf8"))
          .join("\n"),
    );
    const one = async (q, p = []) => (await db.query(q, p)).rows[0];
    assert.deepEqual(
      await one(
        "select relrowsecurity,has_table_privilege('authenticated',oid,'SELECT') as client,has_table_privilege('anon',oid,'INSERT') as guest from pg_class where relname='desk_letters'",
      ),
      { relrowsecurity: true, client: false, guest: false },
    );
    assert.equal(
      (
        await one(
          "select count(*) as n from pg_proc where proname in ('desk_incoming','desk_reserve_reply') and has_function_privilege('anon',oid,'EXECUTE')",
        )
      ).n,
      0,
    );
    const box = crypto.randomUUID(),
      thread = crypto.randomUUID(),
      customer = "ada@example.org";
    const receive = async (
      k,
      who = customer,
      c = "support",
      ref = null,
      th = thread,
    ) =>
      (
        await one(
          "select desk_incoming($1,$2,$3,'Test',$4,$5,$6,null,clock_timestamp(),$7) n",
          [k, c, who, box, th, crypto.randomUUID(), ref],
        )
      ).n;
    const id = await receive("one");
    assert.match(String(id), /^[1-9][0-9]{8}$/);
    assert.equal(id, await receive("one"));
    const version = await one(
      "select updated_at::text as stamp from desk_tickets where id=$1",
      [id],
    );
    const reserve = () =>
      one("select desk_reserve_reply($1,$2,'reply','Agent') as k", [
        id,
        version.stamp,
      ]);
    assert.ok((await reserve()).k);
    assert.equal((await reserve()).k, null);
    await db.exec("update desk_tickets set status='Closed'");
    await receive("one");
    assert.equal(
      (await one("select status from desk_tickets")).status,
      "Closed",
    );
    assert.equal(id, await receive("two"));
    assert.equal((await one("select status from desk_tickets")).status, "New");
    assert.equal(
      id,
      await receive("three", customer, "support", id, crypto.randomUUID()),
    );
    assert.notEqual(
      id,
      await receive("four", "eve@example.org", "support", id),
    );
    assert.notEqual(id, await receive("five", customer, "info", id));
    assert.equal(
      (await one("select count(*) n from desk_letters where ticket=$1", [id]))
        .n,
      4,
    );
  } finally {
    await db.close();
  }
});
test("Staff need ticket and mailbox rights. Info is owner only", async () => {
  const result = await build({
    stdin: {
      contents: 'export * from "./lib/desk/policy"',
      resolveDir: process.cwd(),
    },
    bundle: true,
    write: false,
    platform: "node",
    format: "esm",
  });
  const { ticketAccess } = await import(
    "data:text/javascript;base64," +
      Buffer.from(result.outputFiles[0].text).toString("base64")
  );
  assert.equal(ticketAccess("support", ["tickets"]), false);
  assert.equal(ticketAccess("support", ["support"]), false);
  assert.equal(ticketAccess("support", ["tickets", "support"]), true);
  assert.equal(ticketAccess("enquiry", ["tickets", "support"]), false);
  assert.equal(ticketAccess("info", ["tickets", "info", "email_reply"]), false);
  assert.equal(ticketAccess("info", [], true), true);
});
test("Customer text is fetched only from the selected mailbox and replies use the stored customer address", async () => {
  const mocks = {
    "@/lib/supabase/server":
      "export const createAdminClient=()=>globalThis.ticketMock",
    "@/lib/auth-actions": "export const allowAuthRequest=async()=>true",
    "@/lib/email":
      "export const sendEmail=async m=>{globalThis.ticketSent=m;return {success:true}}",
  };
  const result = await build({
    stdin: {
      contents: 'export * from "./lib/desk/letters"',
      resolveDir: process.cwd(),
    },
    bundle: true,
    write: false,
    platform: "node",
    format: "esm",
    plugins: [
      {
        name: "mocks",
        setup(b) {
          b.onResolve({ filter: /.*/ }, (a) =>
            a.path in mocks ? { path: a.path, namespace: "m" } : null,
          );
          b.onLoad({ filter: /.*/, namespace: "m" }, (a) => ({
            contents: mocks[a.path],
          }));
        },
      },
    ],
  });
  const { readLetter, reply } = await import(
    "data:text/javascript;base64," +
      Buffer.from(result.outputFiles[0].text).toString("base64")
  );
  const t = {
    id: 38,
    customer: "ada@example.org",
    mailbox: "support",
    assignee: "officer",
    status: "Assigned",
    subject: "Payment",
    updated_at: "latest",
  };
  const m = {
    id: "email",
    direction: "inbound",
    from: t.customer,
    to: ["support@coovantaos.com.ng"],
    html: "<script>bad()</script><p>Help</p>",
  };
  const old = globalThis.fetch,
    key = process.env.RESEND_TICKET_API_KEY;
  try {
    process.env.RESEND_TICKET_API_KEY = "testonly";
    globalThis.fetch = async (url, opts) => {
      assert.equal(
        url,
        "https://api.resend.com/inboxes/inbox/threads/thread/emails/email",
      );
      assert.equal(opts.headers.Authorization, "Bearer testonly");
      return Response.json(m);
    };
    const row = { inbox_id: "inbox", thread_id: "thread", email_id: "email" };
    assert.equal(await readLetter(row, t), "Help");
    assert.equal(await readLetter(row, { ...t, mailbox: "info" }), null);
    const db = {
      from() {
        return this;
      },
      insert() {
        return this;
      },
      select() {
        return this;
      },
      order() {
        return this;
      },
      limit() {
        return this;
      },
      eq() {
        return this;
      },
      update() {
        return this;
      },
      maybeSingle: async () => ({
        data: { message_id: "<original@example.org>" },
      }),
      rpc: async () => ({ data: "reserved" }),
    };
    globalThis.ticketMock = db;
    const a = {
      id: "officer",
      name: "Officer",
      permissions: ["tickets", "email_reply", "support"],
    };
    assert.equal(
      (await reply(t, { ...a, id: "other" }, false, "latest", "Hi")).status,
      403,
    );
    assert.equal(
      (await reply({ ...t, status: "Closed" }, a, false, "latest", "Hi"))
        .status,
      409,
    );
    assert.equal((await reply(t, a, false, "previous", "Hi")).status, 409);
    assert.equal((await reply(t, a, false, "latest", "Hi")).status, 200);
    assert.equal(globalThis.ticketSent.to, t.customer);
    assert.equal(globalThis.ticketSent.threadId, "<original@example.org>");
    assert.match(globalThis.ticketSent.subject, /COO-000038/);
  } finally {
    globalThis.fetch = old;
    delete globalThis.ticketMock;
    delete globalThis.ticketSent;
    if (key === undefined) delete process.env.RESEND_TICKET_API_KEY;
    else process.env.RESEND_TICKET_API_KEY = key;
  }
});
