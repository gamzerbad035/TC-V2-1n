import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
async function bundle(contents, mocks = {}) {
  const r = await build({
    stdin: { contents, resolveDir: process.cwd(), loader: "ts" },
    platform: "node",
    bundle: true,
    format: "esm",
    write: false,
    plugins: [
      {
        name: "fixtures",
        setup(b) {
          b.onResolve({ filter: /.*/ }, (a) =>
            a.path in mocks ? { path: a.path, namespace: "fixture" } : null,
          );
          b.onLoad({ filter: /.*/, namespace: "fixture" }, (a) => ({
            contents: mocks[a.path],
          }));
        },
      },
    ],
  });
  return import(
    "data:text/javascript;base64," +
      Buffer.from(r.outputFiles[0].text).toString("base64")
  );
}
import { createHmac } from "node:crypto";
import { Resend } from "resend";
function message(extra = {}) {
  const received_at = new Date().toISOString();
  return {
    type: "inbox.thread.created",
    created_at: received_at,
    data: {
      inbox_id: crypto.randomUUID(),
      thread_id: crypto.randomUUID(),
      thread: { folder: "inbox" },
      email: {
        id: crypto.randomUUID(),
        received_at,
        direction: "inbound",
        from: "Ada <ADA@example.org>",
        to: ["Support <support@coovantaos.com.ng>"],
        message_id: "<message@customer.example>",
        subject: "Billing help",
        ...extra,
      },
    },
  };
}
test("Only first inbound messages to public team inboxes qualify. Avoid automatic loops and internal notices", async () => {
  const { inboxReceipt: makeReceipt } = await bundle(
    'export * from "./lib/inbox-receipt"',
  );
  const inboxReceipt = (m) => makeReceipt(m, 42);
  for (const channel of ["support", "enquiry", "info"]) {
    const m = message({
      to: [channel + "@coovantaos.com.ng"],
      subject: "<untrusted subject>",
      reply_to: ["not-the-sender@example.net"],
    });
    const r = inboxReceipt(m);
    assert.equal(r.channel, channel);
    assert.equal(r.to, "ada@example.org");
    assert.ok(r.automatic);
    assert.match(r.subject, /COO-000042/);
    assert.match(r.text, /COO-000042/);
    assert.match(r.html, /coovantaos-logo.png/);
    assert.match(r.text, /24 hours/);
    assert.doesNotMatch(JSON.stringify(r), /untrusted subject|not-the-sender/);
    assert.equal(r.threadId, m.data.email.message_id);
    assert.equal(inboxReceipt(m).idempotencyKey, r.idempotencyKey);
  }
  for (const change of [
    { direction: "outbound" },
    { to: ["billing@coovantaos.com.ng"] },
    { from: "notifications@coovantaos.com.ng" },
    { from: "Support <support@coovantaos.com.ng>" },
    { from: "no-reply@example.org" },
    { from: "MAILER-DAEMON@server.example" },
    { from: "sender@example.com\r\nBCC: victim@example.org" },
    { subject: "Automatic reply: Your request" },
    { subject: "Out of office" },
    { subject: "Re: update" },
    { subject: "Mail delivery failed" },
    { received_at: new Date(Date.now() - 10800000).toISOString() },
  ])
    assert.equal(inboxReceipt(message(change)), null, JSON.stringify(change));
  assert.equal(
    inboxReceipt({ ...message(), type: "inbox.email.received" }),
    null,
  );
  const spam = message();
  spam.data.thread.folder = "spam";
  assert.equal(inboxReceipt(spam), null);
  assert.equal(
    inboxReceipt(message({ message_id: "<a@a.com>\nInjected: hi" })).threadId,
    undefined,
  );
});
test("Signed Resend events use production only, a stable retry key, matching sender, and suppression headers", async () => {
  const secret = Buffer.alloc(32, 15);
  const oldKey = process.env.RESEND_API_KEY,
    oldSecret = process.env.RESEND_INBOX_WEBHOOK_SECRET;
  process.env.RESEND_API_KEY = "fixture-only";
  process.env.RESEND_INBOX_WEBHOOK_SECRET =
    "whsec_" + secret.toString("base64");
  const out = [];
  globalThis.__verifyReceipt = new Resend("test-key").webhooks;
  globalThis.__outReceipt = async (m, opts) => {
    out.push({ m, opts });
    return globalThis.__failedReceipt
      ? { data: null, error: { name: "simulated_failure" } }
      : { data: { id: "accepted" } };
  };
  try {
    const { POST } = await bundle(
      'export * from "./app/api/webhooks/resend/route"',
      {
        "@/lib/supabase/server":
          "export const createAdminClient=()=>({rpc:async()=>({data:42})})",
        "@/lib/auth-actions":
          "export const allowAuthRequest=async()=>!globalThis.__limitedReceipt",
        resend:
          "export class Resend { webhooks=globalThis.__verifyReceipt;emails={send:globalThis.__outReceipt} }",
        react: "export function createElement(){}",
      },
    );
    const body = message();
    const post = (data = body, options = {}) => {
      const now = String(Math.floor(Date.now() / 1000) - (options.age || 0));
      const id = "evt_" + crypto.randomUUID();
      const raw = JSON.stringify(data);
      const mac = createHmac("sha256", secret)
        .update(id + "." + now + "." + raw)
        .digest("base64");
      return POST(
        new Request(
          "https://" +
            (options.host || "coovantaos.com.ng") +
            "/api/webhooks/resend",
          {
            method: "POST",
            body: raw + (options.tamper ? " " : ""),
            headers: options.unsigned
              ? {}
              : {
                  "svix-id": id,
                  "svix-timestamp": now,
                  "svix-signature": "v1," + mac,
                },
          },
        ),
      );
    };
    assert.equal(
      (await post(body, { host: "tenant.coovantaos.com.ng" })).status,
      404,
    );
    for (const options of [{ unsigned: true }, { age: 900 }, { tamper: true }])
      assert.equal((await post(body, options)).status, 403);
    assert.equal(
      (await post(message({ from: "no-reply@example.org" }))).status,
      200,
    );
    globalThis.__limitedReceipt = true;
    assert.equal((await post()).status, 200);
    delete globalThis.__limitedReceipt;
    assert.equal(out.length, 0);
    globalThis.__failedReceipt = true;
    assert.equal((await post()).status, 503);
    delete globalThis.__failedReceipt;
    assert.equal((await post()).status, 200);
    assert.equal(out.length, 2);
    assert.deepEqual(out[0], out[1]);
    assert.ok(out[0].opts.idempotencyKey.startsWith("inbox-receipt-"));
    const { m } = out[0];
    assert.equal(m.from, "CoovantaOS Support <support@coovantaos.com.ng>");
    assert.equal(m.replyTo, "support@coovantaos.com.ng");
    assert.equal(m.headers["Auto-Submitted"], "auto-replied");
    assert.equal(m.headers["X-Auto-Response-Suppress"], "All");
    assert.equal(m.headers["In-Reply-To"], body.data.email.message_id);
    assert.deepEqual(m.to, ["ada@example.org"]);
  } finally {
    delete globalThis.__outReceipt;
    delete globalThis.__verifyReceipt;
    delete globalThis.__failedReceipt;
    delete globalThis.__limitedReceipt;
    if (oldKey === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = oldKey;
    if (oldSecret === undefined) delete process.env.RESEND_INBOX_WEBHOOK_SECRET;
    else process.env.RESEND_INBOX_WEBHOOK_SECRET = oldSecret;
  }
});
