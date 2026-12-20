import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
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
const id = "10000000-0000-4000-8000-000000000001";
const host = "desk-" + "f".repeat(40) + ".coovantaos.com.ng";
const mocks = {
  "./image":
    "export const preparePhoto=async()=>{throw Error('No image processing without reply access')}",
  "@/lib/supabase/server":
    "export const createAdminClient=()=>globalThis.__desk",
  "@/lib/auth-actions": "export const allowAuthRequest=async()=>true",
  "@/lib/email":
    "export const sendEmail=async msg=>{globalThis.__testMail=msg;return {success:true}}",
  "@/lib/console/server":
    "export const platformActor=async()=>null,recordAdminEvent=async()=>true",
  "@/lib/whatsapp/server":
    "export const waConfig=()=>({}),sendReply=async()=>{throw Error()}",
  resend: "export class Resend {}",
  "next/server":
    "export class NextResponse {static json(body){return {body,cookies:{set:(name,value,opts)=>{globalThis.__deskCookie={name,value,opts}}},status:200}}}",
  bcryptjs:
    'export default {hash:async v=>"hashed-"+v,compare:async(v,h)=>h==="hashed-"+v}',
};
function req(body, cookie = "", origin = host) {
  return new Request("https://" + host + "/api/desk/session", {
    method: body ? "POST" : "GET",
    headers: {
      host,
      cookie,
      origin: "https://" + origin,
      "content-type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
}
test("Officer data is service-only, seats are unique and removing rights returns open work to the queue", async () => {
  const db = new PGlite();
  try {
    await db.exec(
      `create role anon;create role authenticated;create role service_role bypassrls;
 create table support_conversations (channel text,assigned_id uuid,assigned_name text,status text,last_message_at timestamptz);` +
        readFileSync(
          "supabase/migrations/20261217121000_whatsapp_inbox.sql",
          "utf8",
        ) +
        readFileSync(
          "supabase/migrations/20261218161000_support_officers.sql",
          "utf8",
        ),
    );
    const rows = async (q) => (await db.query(q)).rows;
    for (const table of [
      "desk_officers",
      "desk_tickets",
      "desk_notes",
      "desk_mail_replies",
      "desk_events",
    ]) {
      assert.deepEqual(
        await rows(
          "select relrowsecurity,has_table_privilege('authenticated',oid,'SELECT') as client, has_table_privilege('anon',oid,'INSERT') as guest from pg_class where relname='" +
            table +
            "'",
        ),
        [{ relrowsecurity: true, client: false, guest: false }],
      );
    }
    const insert =
      "insert into desk_officers(seat,name,email,title) values(1,'Name','officer@test.invalid','Support')";
    await db.exec(insert);
    await assert.rejects(db.exec(insert.replace("officer@", "other@")));
    await assert.rejects(db.exec(insert.replace("values(1", "values(3")));
    await assert.rejects(
      db.exec("update desk_officers set permissions='{owner}'"),
    );
    await db.exec(`update desk_officers set id='${id}',password_hash='fixture',state='active',permissions='{whatsapp,wa_reply,live,tickets}';
 insert into wa_threads(line_id,customer,display_name,last_inbound,state,owner_id,owner_name)values('line','cust','Name',now(),'active','${id}','Test');
 insert into support_conversations values('platform','${id}','Test','active',now());
 insert into desk_tickets(subject,details,source,priority,status,assignee,created_by) values('Help','Test','Email','High','In progress','${id}','${id}');
 update desk_officers set permissions='{whatsapp,live,tickets}';`);
    assert.deepEqual(await rows("select state,owner_id from wa_threads"), [
      { state: "waiting", owner_id: null },
    ]);
    assert.equal(
      (await rows("select status from support_conversations"))[0].status,
      "active",
    );
    await db.exec("update desk_officers set state='suspended'");
    assert.deepEqual(
      await rows("select status,assigned_id from support_conversations"),
      [{ status: "waiting", assigned_id: null }],
    );
    assert.deepEqual(await rows("select status,assignee from desk_tickets"), [
      { status: "Escalated", assignee: null },
    ]);
    await db.exec("update desk_officers set state='retired';" + insert);
  } finally {
    await db.close();
  }
});
test("Staff invitations, mandatory verification, scope checks, revocation and owner-only changes", async () => {
  process.env.SUPPORT_DESK_HOST = host;
  const api = await bundle(
    'export * from "./lib/desk/server";export * from "./lib/desk/team";export * from "./lib/desk/policy";export * from "./lib/desk/mail";export {POST as sign} from "./app/api/desk/session/route";export {POST as wa} from "./app/api/desk/whatsapp/route";export {POST as team} from "./app/api/super_admin/team/route";export {work} from "./lib/desk/work"',
    mocks,
  );
  const owner = {
    id: crypto.randomUUID(),
    name: "Owner",
    email: "owner@example.invalid",
  };
  let row,
    events = [];
  globalThis.__desk = {
    rpc: async () => ({ data: 0 }),
    from(t) {
      const match = [];
      let op;
      const q = {
        eq(k, v) {
          match.push((r) => r[k] === v);
          return q;
        },
        neq(k, v) {
          match.push((r) => r[k] !== v);
          return q;
        },
        gt(k, v) {
          match.push((r) => r[k] > v);
          return q;
        },
        select() {
          return q;
        },
        insert(d) {
          if (t === "desk_events") {
            events.push(d);
            return {};
          }
          row = { id, revision: crypto.randomUUID(), ...d };
          return q;
        },
        update(d) {
          op = d;
          return q;
        },
        maybeSingle() {
          return q.single();
        },
        single() {
          assert.equal(t, "desk_officers");
          if (!row || !match.every((m) => m(row))) return { data: null };
          if (op) Object.assign(row, op);
          return { data: { ...row } };
        },
      };
      return q;
    },
  };
  try {
    const body = {
      action: "invite",
      seat: 1,
      name: "Officer",
      title: "Technical",
      permissions: ["whatsapp"],
      email: "example@test.invalid",
    };
    assert.equal((await api.team(req(body))).status, 403);
    for (const permissions of [
      ["wa_reply"],
      ["owner"],
      ["email_reply"],
      ["resolve"],
      [],
    ])
      assert.equal(
        (await api.manage(owner, { ...body, permissions })).status,
        400,
      );
    assert.equal(
      (await api.manage(owner, { ...body, email: "support@coovantaos.com.ng" }))
        .status,
      400,
    );
    assert.equal((await api.manage(owner, body)).status, 200);
    const invite = globalThis.__testMail.text.split("#invite=")[1];
    assert.equal(invite.length, 64);
    assert.notEqual(row.invite_hash, invite);
    const login = {
      action: "login",
      email: row.email,
      password: "Test-only-12345",
    };
    const activate = { action: "activate", invite, password: login.password };
    assert.equal(
      (await api.sign(req(activate, "", "other.invalid"))).status,
      403,
    );
    assert.equal((await api.sign(req(activate))).status, 200);
    assert.equal((await api.sign(req(activate))).status, 401);
    assert.ok(!row.session_hash);
    const { challenge } = await (await api.sign(req(login))).json();
    assert.equal(challenge.length, 64);
    assert.ok(!row.session_hash);
    const code = globalThis.__testMail.text.match(/\d{6}/)[0];
    const verify = { action: "verify", code, challenge };
    assert.equal(
      (await api.sign(req({ ...verify, code: "000000" }))).status,
      401,
    );
    assert.equal((await api.sign(req(verify))).status, 200);
    assert.equal((await api.sign(req(verify))).status, 401);
    const cookie = globalThis.__deskCookie;
    assert.ok(
      cookie.opts.httpOnly &&
        cookie.opts.secure &&
        !cookie.opts.domain &&
        cookie.opts.sameSite === "strict",
    );
    const value = cookie.name + "=" + cookie.value;
    assert.equal((await api.officer(req(null, value), "whatsapp")).id, id);
    assert.equal(await api.officer(req(null, value), "tickets"), null);
    assert.equal(
      (await api.wa(req({ action: "take", id }, value))).status,
      403,
    );
    const photo = new FormData();
    photo.set("action", "reply");
    photo.set("id", id);
    photo.set("image", new Blob(["test"], { type: "image/jpeg" }));
    assert.equal(
      (
        await api.wa(
          new Request("https://" + host + "/api/desk/whatsapp", {
            method: "POST",
            headers: { host, cookie: value, origin: "https://" + host },
            body: photo,
          }),
        )
      ).status,
      403,
    );
    assert.equal((await api.team(req(body, value))).status, 403);
    assert.equal(
      (
        await api.work(
          new Request("https://" + host + "/?section=tickets"),
          row,
        )
      ).status,
      403,
    );
    assert.equal(
      (
        await api.work(
          new Request("https://" + host + "/?section=mail&channel=info"),
          { ...row, permissions: api.keys },
        )
      ).status,
      403,
    );
    assert.equal(
      api.belongs(
        { from: "sender@example.invalid", to: ["info@coovantaos.com.ng"] },
        "support",
      ),
      false,
    );
    assert.equal(
      api.belongs(
        {
          from: "sender@example.invalid",
          to: ["Support <support@coovantaos.com.ng>"],
        },
        "support",
      ),
      true,
    );
    const suspend = { action: "suspend", id, revision: row.revision };
    assert.equal((await api.manage(owner, suspend)).status, 200);
    assert.equal(await api.officer(req(null, value)), null);
    assert.equal((await api.manage(owner, suspend)).status, 409);
    assert.equal((await api.sign(req(login))).status, 401);
    assert.ok(!JSON.stringify(events).includes(invite));
  } finally {
    delete globalThis.__desk;
    delete globalThis.__deskCookie;
    delete globalThis.__testMail;
    delete process.env.SUPPORT_DESK_HOST;
  }
});
test("The desk never reads mail with the sending key and filters each message against its permitted recipient", async () => {
  const { mailWork } = await bundle('export * from "./lib/desk/mail"', {
    ...mocks,
    "@/lib/supabase/server": "export const createAdminClient=()=>({})",
    resend: `export class Resend {
 constructor(key){if(key!=="fixture-reading")throw Error("Wrong key")}
 emails={receiving:{list:async()=>({data:{data:["support","enquiry","info"].map(c=>({to:[c+"@coovantaos.com.ng"],from:"customer@example.invalid",id:c,subject:c}))}}),get:async()=>({data:{to:["info@coovantaos.com.ng"],subject:"Private",from:"other@example.invalid"}})}}
 }`,
  });
  const old = process.env.RESEND_RECEIVING_API_KEY;
  try {
    delete process.env.RESEND_RECEIVING_API_KEY;
    const read = (channel, query = "") =>
      mailWork(
        new Request(
          "https://" + host + "/?section=mail&channel=" + channel + query,
        ),
        { id, name: "Test", permissions: ["support"] },
      );
    assert.equal((await read("support")).status, 409);
    process.env.RESEND_RECEIVING_API_KEY = "fixture-reading";
    assert.equal((await read("enquiry")).status, 403);
    assert.equal((await read("support", "&id=" + id)).status, 403);
    assert.deepEqual(
      (await (await read("support")).json()).items.map((m) => m.subject),
      ["support"],
    );
  } finally {
    if (old === undefined) delete process.env.RESEND_RECEIVING_API_KEY;
    else process.env.RESEND_RECEIVING_API_KEY = old;
  }
});
