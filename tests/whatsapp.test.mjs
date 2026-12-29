import test from "node:test";
import sharp from "sharp";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
async function bundle(contents, mocks = {}) {
  // Keep the native image codec outside the in-memory JavaScript bundle.
  globalThis.__waSharp = sharp;
  mocks = { sharp: "export default globalThis.__waSharp", ...mocks };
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
const migration = "supabase/migrations/20261217121000_whatsapp_inbox.sql";
test("WhatsApp inbox isolates chats, locks handoff, expires replies and handles duplicate events", async () => {
  const db = new PGlite();
  try {
    await db.exec(
      "create role anon;create role authenticated;create role service_role bypassrls;" +
        readFileSync(migration, "utf8") +
        readFileSync(
          "supabase/migrations/20261218090500_whatsapp_reply_routing.sql",
          "utf8",
        ) + readFileSync("supabase/migrations/20261229120100_whatsapp_customer_restart.sql", "utf8"),
    );
    for (const role of ["anon", "authenticated"]) {
      await db.exec("set role " + role);
      for (const name of ["wa_threads", "wa_messages"])
        await assert.rejects(
          db.exec("select * from " + name),
          /permission denied/,
        );
      await assert.rejects(
        db.exec(
          "select public.wa_receive('a','b','c',now(),'x','hi','menu',true,null)",
        ),
        /permission denied/,
      );
      await db.exec("reset role");
    }
    await db.exec("set role service_role");
    const query = async (sql, args = []) =>
      (await db.query(sql, args)).rows[0]?.v;
    const recv = (id, intent = "menu", auto = true) =>
      query(
        "select public.wa_receive('line','customer','Name',clock_timestamp(),$1,'hi',$2,$3,null) as v",
        [id, intent, auto],
      );
    const owner = "00000000-0000-4000-9000-000000000011";
    const { thread, state } = await recv("one");
    assert.equal(state, "bot");
    assert.equal(await recv("one"), null);
    const receiveBoth = (id, age, phone) =>
      query(
        "select public.wa_receive('line','customer','Name',clock_timestamp()-$1::interval,$2,'hi','menu',true,$3) as v",
        [age, id, phone],
      );
    const route = () => query("select reply_phone as v from public.wa_threads");
    await receiveBoth("both", "0 seconds", "2348100000000");
    assert.equal(await route(), "2348100000000");
    await receiveBoth("both", "0 seconds", "2348100000001");
    await receiveBoth("delayed", "10 minutes", "2348100000002");
    assert.equal(await route(), "2348100000000");
    await receiveBoth("hidden", "0 seconds", null);
    assert.equal(await route(), null);
    const reserve = (who, expected, key) =>
      query("select public.wa_reserve($1,'line',$2,$3,$4,'Reply') as v", [
        thread,
        who,
        expected,
        key,
      ]);
    assert.ok(await reserve(null, "bot", "first"));
    assert.equal(await reserve(null, "bot", "first"), null);
    assert.equal((await recv("two", "human")).state, "waiting");
    assert.equal(await recv("three"), null);
    assert.equal(await recv("disabled","start",false),null);
    assert.equal((await recv("restart","start")).state,"bot");
    assert.equal((await recv("human2","human")).state,"waiting");
    assert.equal((await query("select public.wa_receive('line','customer','Name',clock_timestamp(),'explicit','MENU','menu',true,null) as v")).state,"bot");
    assert.equal((await recv("human3","human")).state,"waiting");
    const take = async () =>
      db.query(
        "update public.wa_threads set state='active',owner_id=$1 where id=$2 and state='waiting' and owner_id is null returning id",
        [owner, thread],
      );
    assert.equal((await take()).rows.length, 1);
    assert.equal((await take()).rows.length, 0);
    assert.equal(await recv("four"), null);
    assert.equal(await recv("assigned-start","start"),null);
    assert.equal(await reserve(null, "waiting", "handoff"), null);
    assert.equal(await reserve(null, "bot", "auto-menu:one"), null);
    assert.equal(
      await reserve(owner.replace("11", "21"), "active", "bad"),
      null,
    );
    assert.ok(await reserve(owner, "active", "good"));
    await db.exec(
      "update public.wa_threads set last_inbound=now()-interval '24 hours'",
    );
    assert.equal(await reserve(owner, "active", "late"), null);
    assert.equal(await recv("five", "stop"), null);
    assert.equal(await reserve(owner, "active", "afterstop"), null);
    assert.equal(await recv("six"), null);
    assert.equal((await recv("seven", "start")).state, "bot");
    assert.equal(await recv("eight", "pricing", false), null);
    assert.equal(
      await query("select state as v from public.wa_threads"),
      "waiting",
    );
  } finally {
    await db.close();
  }
});
test("WhatsApp validates signed events, filters lines, uses live prices and addresses only the sender", async (t) => {
  const mock = (globalThis.__wa = {
    calls: [],
    rpc: async (name, args) => {
      mock.calls.push([name, args]);
      if (name === "wa_receive")
        return {
          data: args.p_auto ? { thread: "thread", state: "bot" } : null,
        };
      if (args.p_key === "auto-menu:taken") return { data: null };
      return { data: "reservation" };
    },
    from() {
      return {
        update() {
          return {
            eq() {
              return this;
            },
          };
        },
      };
    },
  });
  const sends = [];
  const env = {
    META_APP_SECRET: "test-app",
    WHATSAPP_VERIFY_TOKEN: "test-verify",
    WHATSAPP_PHONE_NUMBER_ID: "123",
    WHATSAPP_BUSINESS_ACCOUNT_ID: "456",
    WHATSAPP_ACCESS_TOKEN: "test-token",
    WHATSAPP_AUTOMATION_ENABLED: "false",
  };
  const previous = { ...process.env };
  Object.assign(process.env, env);
  t.after(() => {
    for (const k in env)
      if (previous[k] === undefined) delete process.env[k];
      else process.env[k] = previous[k];
    delete globalThis.__wa;
  });
  t.mock.method(globalThis, "fetch", async (url, init) => {
    sends.push([url, JSON.parse(init.body)]);
    if (mock.reject)
      return Response.json({ error: { code: 190 } }, { status: 401 });
    return Response.json({ messages: [{ id: "out" }] });
  });
  const { GET, POST, intent, menu } = await bundle(
    'export * from "./app/api/whatsapp/webhook/route";export * from "./lib/whatsapp/menu"',
    {
      "server-only": "",
      "@/lib/supabase/server":
        "export const createAdminClient=()=>globalThis.__wa",
      "@/lib/pricing-server":
        "export const currentPricing=async()=>({prices:{basic_monthly:23150,basic_annual:231500,standard_monthly:5,standard_annual:8,premium_monthly:9,premium_annual:10}})",
    },
  );
  const url = "https://coovantaos.com.ng/api/whatsapp/webhook";
  assert.equal(
    GET(new Request("https://example.invalid/api/whatsapp/webhook")).status,
    404,
  );
  assert.equal(GET(new Request(url)).status, 403);
  assert.equal(
    await GET(
      new Request(
        url +
          "?hub.mode=subscribe&hub.verify_token=test-verify&hub.challenge=456",
      ),
    ).text(),
    "456",
  );
  const value = {
    metadata: {
      phone_number_id: "123",
      display_phone_number: "+234 912 664 2933",
    },
    messaging_product: "whatsapp",
    contacts: [{ user_id: "NG.100200", profile: { name: "Khalifa Ahmad" } }],
    messages: [
      {
        id: "x",
        from_user_id: "NG.100200",
        timestamp: String(Math.floor(Date.now() / 1000)),
        type: "text",
        text: { body: "hello" },
      },
    ],
  };
  const entry = { id: "456", changes: [{ field: "messages", value }] };
  const post = async (secret = "test-app") => {
    const body = JSON.stringify({
      object: "whatsapp_business_account",
      entry: [entry],
    });
    return POST(
      new Request(url, {
        method: "POST",
        headers: {
          "x-hub-signature-256":
            "sha256=" + createHmac("sha256", secret).update(body).digest("hex"),
        },
        body,
      }),
    );
  };
  assert.equal((await post("forged")).status, 403);
  assert.equal(mock.calls.length, 0);
  value.metadata.phone_number_id = "999";
  assert.equal((await post()).status, 200);
  assert.equal(mock.calls.length, 0);
  value.metadata.phone_number_id = "123";
  await post();
  assert.equal(sends.length, 0);
  process.env.WHATSAPP_AUTOMATION_ENABLED = "true";
  value.messages[0].id = "y";
  await post();
  assert.equal(sends.length, 2);
  const flyer = sends[0][1],
    list = sends[1][1];
  assert.equal(flyer.recipient, "NG.100200");
  assert.equal(flyer.type, "image");
  assert.equal(
    flyer.image.link,
    "https://coovantaos.com.ng/images/whatsapp-welcome.jpg",
  );
  assert.equal(flyer.image.caption, "Hello, Khalifa! Welcome to CoovantaOS.");
  assert.equal(list.recipient, flyer.recipient);
  assert.equal(list.type, "interactive");
  assert.equal(list.interactive.type, "list");
  assert.equal(list.interactive.header.type, "text");
  assert.equal(list.interactive.action.button, "Choose an option");
  assert.equal(list.interactive.action.sections[0].rows.length, 5);
  assert.deepEqual(list.interactive.action, menu.interactive.action);
  assert.match(list.interactive.body.text, /today[?]\n\nChoose an option/);
  assert.doesNotMatch(list.interactive.body.text, /Welcome|1\. Start/);
  assert.deepEqual(
    mock.calls.slice(-2).map(([, args]) => args.p_key),
    ["auto:y", "auto-menu:y"],
  );
  assert.ok(
    mock.calls
      .slice(-2)
      .every(
        ([, args]) => args.p_expected === "bot" && args.p_thread === "thread",
      ),
  );
  value.messages[0].id = "taken";
  await post();
  assert.equal(mock.calls.at(-1)[1].p_key, "auto-menu:taken");
  assert.equal(sends.length, 3);
  mock.reject = true;
  value.messages[0].id = "rejected";
  await post();
  assert.equal(sends.length, 4);
  assert.equal(mock.calls.at(-1)[1].p_key, "auto:rejected");
  mock.reject = false;
  value.messages[0].id = "menu";
  value.messages[0].text.body = "MENU";
  await post();
  assert.equal(sends.length, 5);
  assert.deepEqual(sends.at(-1)[1].interactive, menu.interactive);
  sends.length = 0;
  value.messages = [
    {
      id: "z",
      timestamp: value.messages[0].timestamp,
      from: "2348100000000",
      interactive: {
        list_reply: { id: "pricing", title: "Plans and pricing" },
      },
    },
  ];
  await post();
  assert.equal(sends.length, 1);
  assert.equal(sends[0][1].to, "2348100000000");
  assert.match(sends[0][1].text.body, /₦23,150/);
  value.messages[0].from_user_id = "NG.100200";
  value.messages[0].id = "both";
  await post();
  assert.equal(mock.calls.at(-2)[1].p_customer, "NG.100200");
  assert.equal(mock.calls.at(-2)[1].p_reply_phone, "2348100000000");
  assert.equal(sends[1][1].to, "2348100000000");
  assert.equal(sends[1][1].recipient, undefined);
  delete value.messages[0].from;
  value.contacts = [{ user_id: "NG.999", wa_id: "2348200000000" }];
  value.messages[0].id = "unrelated";
  await post();
  assert.equal(mock.calls.at(-2)[1].p_reply_phone, null);
  assert.equal(sends[2][1].recipient, "NG.100200");
  assert.equal(intent("agent"), "human");
  assert.equal(intent("STOP"), "stop");
  assert.equal(intent("4"), "login");
  assert.equal(intent("I need help with an invoice"), "human");
});
test("WhatsApp rejects unsigned-in console requests before reading any contacts", async () => {
  const api = await bundle(
    'export * from "./app/api/super_admin/whatsapp/route"',
    {
      "server-only": "",
      "@/lib/console/server":
        "export const platformActor=async()=>null,recordAdminEvent=async()=>{}",
      "@/lib/supabase/server":
        "export const createAdminClient=()=>{throw Error()}",
    },
  );
  const url = "https://example.invalid/api/super_admin/whatsapp";
  assert.equal((await api.GET(new Request(url))).status, 403);
  assert.equal(
    (
      await api.POST(
        new Request(url, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: "{}",
        }),
      )
    ).status,
    403,
  );
});
test("Manual replies use server routing, redact Graph errors and never retry automatically", async (t) => {
  const id = "11111111-1111-4111-8111-111111111111";
  const env = {
    META_APP_SECRET: "secret-fixture",
    WHATSAPP_ACCESS_TOKEN: "  token-fixture  ",
    WHATSAPP_VERIFY_TOKEN: "verify",
    WHATSAPP_PHONE_NUMBER_ID: "123",
    WHATSAPP_BUSINESS_ACCOUNT_ID: "456",
    WHATSAPP_GRAPH_API_VERSION: "v27.0",
  };
  const previous = { ...process.env };
  Object.assign(process.env, env);
  t.after(() => {
    for (const k in env)
      if (previous[k] === undefined) delete process.env[k];
      else process.env[k] = previous[k];
    delete globalThis.__waAdmin;
  });
  let saved,
    audit,
    calls = 0,
    response,
    duplicate = false;
  const thread = {
    customer: "NG.100200",
    reply_phone: "2348100000000",
    last_inbound: new Date().toISOString(),
  };
  globalThis.__waAdmin = {
    audit(d) {
      audit = d;
    },
    rpc: async () => ({ data: duplicate ? null : id }),
    from(table) {
      return {
        select() {
          return this;
        },
        eq() {
          return this;
        },
        update(values) {
          saved = values;
          return this;
        },
        maybeSingle: async () => ({
          data: table === "super_admins" ? { id } : thread,
        }),
      };
    },
  };
  const api = await bundle(
    'export * from "./app/api/super_admin/whatsapp/route"',
    {
      "server-only": "",
      "@/lib/console/server":
        "export const platformActor=async()=>({userId:'owner'}),recordAdminEvent=async(...args)=>globalThis.__waAdmin.audit(args.at(-1))",
      "@/lib/supabase/server":
        "export const createAdminClient=()=>globalThis.__waAdmin",
    },
  );
  let request,
    upload,
    rejectUpload = false;
  t.mock.method(globalThis, "fetch", async (url, init) => {
    calls++;
    if (url.endsWith("/media")) {
      upload = { url, ...init };
      return rejectUpload
        ? Response.json({ error: { code: 190 } }, { status: 401 })
        : Response.json({ id: "123456" });
    }
    request = { url, ...init, body: JSON.parse(init.body) };
    return response();
  });
  const post = async () =>
    (
      await api.POST(
        new Request("https://example.invalid/api/super_admin/whatsapp", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            id,
            action: "reply",
            key: crypto.randomUUID(),
            body: "private draft",
            customer: "wrong-destination",
          }),
        }),
      )
    ).json();
  response = () =>
    Response.json(
      {
        error: {
          code: 190,
          message: "token-fixture",
          error_data: { details: "private draft" },
        },
      },
      { status: 401 },
    );
  const failure = await post();
  assert.match(failure.error, /access token.*190/);
  assert.equal(failure.rejected, true);
  assert.equal(saved.meta_error_code, 190);
  assert.doesNotMatch(
    JSON.stringify([audit, saved, failure]),
    /token-fixture|private draft|2348100000000/,
  );
  assert.equal(request.url, "https://graph.facebook.com/v27.0/123/messages");
  assert.equal(request.headers.Authorization, "Bearer token-fixture");
  assert.equal(
    request.body.appsecret_proof,
    createHmac("sha256", "secret-fixture")
      .update("token-fixture")
      .digest("hex"),
  );
  assert.equal(request.body.to, thread.reply_phone);
  assert.equal(request.body.recipient, undefined);
  assert.equal(calls, 1);
  thread.reply_phone = null;
  response = () =>
    Response.json({ error: { code: "token-fixture" } }, { status: 400 });
  assert.doesNotMatch((await post()).error, /token-fixture/);
  assert.equal(saved.meta_error_code, null);
  assert.equal(request.body.recipient, thread.customer);
  assert.equal(request.body.to, undefined);
  for (const fail of [
    () => new Response("", { status: 408 }),
    () => new Response("", { status: 503 }),
    () => {
      throw Error("timeout");
    },
  ]) {
    response = fail;
    assert.equal((await post()).rejected, undefined);
    assert.equal(saved.delivery, "unknown");
  }
  assert.equal(calls, 5);
  duplicate = true;
  assert.equal((await post()).rejected, undefined);
  assert.equal(calls, 5);
  duplicate = false;
  response = () => Response.json({ messages: [{ id: "wamid.fixture" }] });
  assert.equal((await post()).ok, true);
  assert.equal(saved.delivery, "accepted");
  assert.equal(calls, 6);
  const jpeg = readFileSync("public/images/whatsapp-welcome.jpg");
  const meta = await sharp(jpeg).metadata();
  assert.equal(meta.width, 1080);
  assert.equal(meta.height, 1080);
  const sendPhoto = (
    bytes = jpeg,
    type = "image/jpeg",
    caption = "Welcome",
    origin = "https://example.invalid",
  ) => {
    const form = new FormData();
    form.set("id", id);
    form.set("action", "reply");
    form.set("key", crypto.randomUUID());
    form.set("body", caption);
    form.set("customer", "wrong-destination");
    form.set("image", new Blob([bytes], { type }), "private-name.jpg");
    return api.POST(
      new Request("https://example.invalid/api/super_admin/whatsapp", {
        method: "POST",
        headers: { origin },
        body: form,
      }),
    );
  };
  assert.equal((await sendPhoto(jpeg, "image/png")).status, 400);
  assert.equal((await sendPhoto(Buffer.from("invalid"))).status, 400);
  assert.equal(
    (await sendPhoto(jpeg, "image/jpeg", "x".repeat(1025))).status,
    400,
  );
  assert.equal(
    (await sendPhoto(jpeg, "image/jpeg", "x", "https://other.invalid")).status,
    400,
  );
  assert.equal((await sendPhoto(Buffer.alloc(3000001))).status, 400);
  duplicate = true;
  assert.equal((await sendPhoto()).status, 409);
  duplicate = false;
  assert.equal(calls, 6);
  assert.equal((await sendPhoto()).status, 200);
  assert.equal(upload.url, "https://graph.facebook.com/v27.0/123/media");
  assert.equal(upload.body.get("file").name, "photo.jpg");
  assert.equal(upload.body.get("file").type, "image/jpeg");
  assert.equal(request.body.type, "image");
  assert.deepEqual(request.body.image, { id: "123456", caption: "Welcome" });
  assert.equal(request.body.recipient, thread.customer);
  assert.equal(calls, 8);
  const png = await sharp(jpeg).resize(40).png().withMetadata().toBuffer();
  assert.equal((await sendPhoto(png, "image/png", "")).status, 200);
  assert.deepEqual(request.body.image, { id: "123456" });
  const clean = await sharp(
    Buffer.from(await upload.body.get("file").arrayBuffer()),
  ).metadata();
  assert.equal(clean.exif, undefined);
  assert.equal(clean.format, "jpeg");
  assert.equal(calls, 10);
  rejectUpload = true;
  assert.equal((await sendPhoto()).status, 409);
  assert.equal(calls, 11);
  assert.equal(saved.delivery, "failed");
  thread.last_inbound = "2020-01-01";
  assert.equal((await sendPhoto()).status, 409);
  assert.equal(calls, 11);
});

test("Local FAQ answers, opt-out and staff escalation use only prepared responses", async () => {
  const { intent, responseFor } = await bundle(
    'export * from "./lib/whatsapp/menu"',
  );
  for (const [topic, examples] of Object.entries({
    menu: ["Good morning!", "hello", "0", "Hi team!", "👋🏽", "Hello 👋"],
    loans: ["Hello, how can I apply for a loan?"],
    savings: ["Good day, how do savings work?"],
    membership: ["How do I join an existing cooperative?"],
    thanks: ["Thank you!"],
    trial: [
      "How do I register my cooperative?",
      "How long is the free trial?",
      "Can I sign up for a free trial?",
    ],
    pricing: [
      "How much is the Basic plan?",
      "What are your monthly fees?",
      "How much does Premium cost per year?",
      "Hi, please what is your pricing?",
      "What plans are available?",
    ],
    contact: [
      "How can I contact you?",
      "What is your support email address?",
      "Phone number",
    ],
    overview: ["What is CoovantaOS?", "What does CoovantaOS do?"],
    office: ["Where is your office located?", "What are your working hours?"],
    demo: ["Could I book a demo for my team?", "Please arrange a walkthrough"],
    login: ["How can I reset my password?", "How do I sign in?"],
    start: ["START"],
    stop: ["STOP!", "please stop", "unsubscribe"],
    human: [
      "I need an agent",
      "speak to a person please",
      "Pricing and demo",
      "I have a billing issue",
      "my otp is 123456",
      "refund my subscription",
      "My login failed",
      "How much is my loan balance?",
      "transfer",
      "my password is 4444",
      "agent pricing",
      "Can I send my BVN?",
      "What is the weather?",
      "https://example.invalid",
      "[Attachment or unsupported message]",
      "Hello please check my account",
      "Pricing refund",
      "My trial is locked",
      "pricing demo",
      "what is the loan fee?",
      "password",
      "login issue",
      "I cannot register",
    ],
  }))
    for (const question of examples)
      assert.equal(intent(question), topic, question);
  const prices = Object.fromEntries(
    ["basic", "standard", "premium"].flatMap((t) => [
      [t + "_monthly", 7321],
      [t + "_annual", 81234],
    ]),
  );
  assert.match(responseFor("pricing", prices).body, /₦7,321/);
  assert.doesNotMatch(responseFor("pricing").body, /₦/);
  for (const addr of ["info", "support", "enquiry"])
    assert.ok(
      responseFor("contact").body.includes(addr + "@coovantaos.com.ng"),
    );
  assert.equal(responseFor("stop"), null);
  for (const name of [
    undefined,
    "2348100000000",
    "https://example.invalid",
    "*admin*",
    "WhatsApp customer",
    "Ali\\nSTOP",
    "Ali\nSTOP",
  ]) {
    const r = responseFor("menu", undefined, "Hi!", name);
    assert.match(r.payload.image.caption, /^Hello! Welcome/);
  }
  const spaced = "Good   morning!";
  const greeting = responseFor(intent(spaced), undefined, spaced);
  assert.equal(greeting.payload.type, "image");
  assert.equal(greeting.body, greeting.payload.image.caption);
  const interactive = greeting.followUp.payload.interactive;
  assert.equal(interactive.action.button, "Choose an option");
  assert.deepEqual(
    interactive.action.sections[0].rows.map((row) => intent(row.id)),
    ["trial", "pricing", "demo", "login", "human"],
  );
  assert.equal(
    responseFor("pricing", prices, "Hello, pricing").followUp,
    undefined,
  );
  for (const key of ["MENU", "0", "START", "help"])
    assert.equal(
      responseFor(intent(key), undefined, key).payload.interactive.type,
      "list",
    );
  assert.equal(
    responseFor(intent("Hello, pricing"), prices, "Hello, pricing").payload
      .type,
    "text",
  );
  const issue = responseFor(
    "human",
    undefined,
    "deposit 123456 not credited",
  ).body;
  assert.match(issue, /transaction reference/);
  assert.doesNotMatch(issue, /123456/);
  assert.match(
    responseFor("human", undefined, "OTP failed").body,
    /credentials/,
  );
  assert.match(responseFor("human").body, /support queue/);
});
