import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, writeFileSync, unlinkSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { build } from "esbuild";
import { pathToFileURL } from "node:url";
const root = new URL("../", import.meta.url).pathname;
async function bundle(entry) {
  const out = await build({
    stdin: { contents: entry, loader: "ts", resolveDir: root },
    bundle: true,
    write: false,
    platform: "node",
    format: "esm",
    tsconfig: root + "tsconfig.json",
  });
  const file =
    root + "node_modules/.support-test-" + crypto.randomUUID() + ".mjs";
  writeFileSync(file, out.outputFiles[0].text);
  try {
    return await import(pathToFileURL(file));
  } finally {
    unlinkSync(file);
  }
}
test("support policy keeps platform and member conversations separate and denies other tenants and members", async () => {
  const { supportScope, canReadSupport } = await bundle(
    'export * from "./lib/support-policy"',
  );
  const coop = { id: "owner", name: "Owner", org: "a", portal: "cooperative" },
    member = { id: "member", name: "Member", org: "a", portal: "member" },
    staff = { id: "staff", name: "Staff", org: "a", portal: "staff" },
    platform = { id: "admin", name: "Admin", org: null, portal: "platform" };
  const c = {
    channel: "members",
    organization_id: "a",
    requester_id: "member",
  };
  assert.equal(canReadSupport(member, false, c), true);
  assert.equal(canReadSupport({ ...member, id: "other" }, false, c), false);
  assert.equal(canReadSupport({ ...staff, org: "b" }, true, c), false);
  assert.equal(canReadSupport(staff, true, c), true);
  assert.equal(canReadSupport(platform, true, c), false);
  assert.equal(canReadSupport(coop, false, c), false);
  assert.equal(canReadSupport(coop, true, c), true);
  assert.equal(supportScope(coop, false).channel, "platform");
});
test("AI hands off account-sensitive questions, missing configuration, provider failures and unsupported answers", async () => {
  const { supportAnswer } = await bundle('export * from "./lib/support-ai"');
  const oldKey = process.env.OPENAI_API_KEY,
    oldModel = process.env.SUPPORT_AI_MODEL,
    oldFetch = globalThis.fetch;
  try {
    delete process.env.OPENAI_API_KEY;
    delete process.env.SUPPORT_AI_MODEL;
    assert.equal(
      (await supportAnswer("How do programmes work?")).handoff,
      true,
    );
    process.env.OPENAI_API_KEY = "fixture";
    process.env.SUPPORT_AI_MODEL = "fixture";
    globalThis.fetch = async () => {
      throw Error("Must not call for sensitive questions");
    };
    assert.equal((await supportAnswer("I was charged twice")).handoff, true);
    globalThis.fetch = async (url, options) => {
      const b = JSON.parse(options.body);
      assert.equal(b.store, false);
      assert.equal(b.tools, undefined);
      return {
        ok: true,
        json: async () => ({
          output: [
            {
              type: "message",
              content: [
                {
                  type: "output_text",
                  text: "Use Settings to enable authenticator authentication.",
                },
              ],
            },
          ],
        }),
      };
    };
    assert.equal(
      (await supportAnswer("How can I enable two factor authentication?"))
        .handoff,
      false,
    );
    globalThis.fetch = async () => ({
      ok: true,
      json: async () => ({
        output: [
          {
            type: "message",
            content: [{ type: "output_text", text: "HANDOFF" }],
          },
        ],
      }),
    });
    assert.equal((await supportAnswer("Unknown question")).handoff, true);
    globalThis.fetch = async () => ({ ok: false });
    assert.equal((await supportAnswer("Help")).handoff, true);
  } finally {
    globalThis.fetch = oldFetch;
    if (oldKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = oldKey;
    if (oldModel === undefined) delete process.env.SUPPORT_AI_MODEL;
    else process.env.SUPPORT_AI_MODEL = oldModel;
  }
});
test("conversation transactions preserve transcript, prevent double claims, reject cross-tenant access and suppress stale AI", async () => {
  const db = new PGlite();
  try {
    await db.exec(
      `create role anon;create role authenticated;create role service_role;create table organizations(id uuid primary key);`,
    );
    const file = readdirSync(root + "supabase/migrations").find((x) =>
      x.endsWith("_live_support_chat.sql"),
    );
    await db.exec(readFileSync(root + "supabase/migrations/" + file, "utf8"));
    const org = crypto.randomUUID(),
      other = crypto.randomUUID(),
      owner = crypto.randomUUID(),
      agent = crypto.randomUUID(),
      agent2 = crypto.randomUUID();
    await db.query("insert into organizations values($1),($2)", [org, other]);
    async function action({
      id = null,
      channel = "platform",
      tenant = org,
      actor = owner,
      name = "Owner",
      isAgent = false,
      action = "start",
      body = "",
      client = null,
      target = null,
      targetName = null,
      after = null,
    } = {}) {
      const r = await db.query(
        "select support_chat_action($1::uuid,$2::text,$3::uuid,$4::uuid,$5::text,$6::boolean,$7::text,$8::text,$9::uuid,$10::uuid,$11::text,$12::bigint) as result",
        [
          id,
          channel,
          tenant,
          actor,
          name,
          isAgent,
          action,
          body,
          client,
          target,
          targetName,
          after,
        ],
      );
      return r.rows[0].result;
    }
    const c = await action();
    assert.equal(c.status, "assistant");
    assert.equal((await action()).id, c.id);
    const client = crypto.randomUUID(),
      m = await action({ id: c.id, action: "message", body: "Hello", client });
    assert.ok(m.messageId);
    assert.equal(
      (await action({ id: c.id, action: "message", body: "Hello", client }))
        .replayed,
      true,
    );
    await assert.rejects(
      action({ id: c.id, action: "message", body: "Altered", client }),
    );
    await assert.rejects(
      action({
        id: c.id,
        tenant: other,
        action: "message",
        body: "No",
        client: crypto.randomUUID(),
      }),
    );
    await assert.rejects(
      action({ id: c.id, actor: agent2, action: "handoff" }),
    );
    await assert.rejects(
      action({ id: c.id, action: "claim", target: agent, targetName: "Agent" }),
    );
    await action({
      id: c.id,
      actor: agent,
      name: "Agent A",
      isAgent: true,
      tenant: null,
      action: "claim",
      target: agent,
      targetName: "Agent A",
    });
    await assert.rejects(
      action({
        id: c.id,
        actor: agent2,
        name: "Agent B",
        isAgent: true,
        tenant: null,
        action: "claim",
        target: agent2,
        targetName: "Agent B",
      }),
    );
    const late = await action({
      id: c.id,
      action: "assistant",
      body: "Too late",
      after: m.messageId,
    });
    assert.equal(late.skipped, true);
    await assert.rejects(
      action({
        id: c.id,
        actor: agent2,
        isAgent: true,
        tenant: null,
        action: "message",
        body: "No",
        client: crypto.randomUUID(),
      }),
    );
    await action({
      id: c.id,
      actor: agent,
      name: "Agent A",
      isAgent: true,
      tenant: null,
      action: "message",
      body: "How can I help?",
      client: crypto.randomUUID(),
    });
    await action({
      id: c.id,
      actor: agent,
      isAgent: true,
      tenant: null,
      action: "resolve",
    });
    await assert.rejects(
      action({
        id: c.id,
        action: "message",
        body: "Closed",
        client: crypto.randomUUID(),
      }),
    );
    const next = await action();
    assert.notEqual(next.id, c.id);
    const a = await action({
      id: next.id,
      action: "message",
      body: "One",
      client: crypto.randomUUID(),
    });
    await action({
      id: next.id,
      action: "message",
      body: "Two",
      client: crypto.randomUUID(),
    });
    assert.equal(
      (
        await action({
          id: next.id,
          action: "assistant",
          body: "Stale",
          after: a.messageId,
        })
      ).skipped,
      true,
    );
    const latest = (
      await db.query(
        "select max(id) as id from support_messages where conversation_id=$1",
        [next.id],
      )
    ).rows[0].id;
    await action({
      id: next.id,
      action: "assistant_handoff",
      body: "Passing to the team",
      after: latest,
    });
    assert.equal(
      (
        await db.query("select status from support_conversations where id=$1", [
          next.id,
        ])
      ).rows[0].status,
      "waiting",
    );
    const member = await action({ channel: "members" });
    assert.equal(member.status, "waiting");
    await assert.rejects(
      action({ id: member.id, channel: "platform", action: "handoff" }),
    );
    await db.exec("set role anon");
    await assert.rejects(db.query("select * from support_messages"));
    await assert.rejects(db.query("select * from support_conversations"));
    await assert.rejects(action());
    await db.exec("reset role");
    assert.equal(
      (
        await db.query(
          "select count(*)::int as n from support_messages where body='Too late'",
        )
      ).rows[0].n,
      0,
    );
  } finally {
    await db.close();
  }
});

test("only Operations administrators receive the staff support permission", async () => {
  const { staffCan } = await bundle(
    'export {staffCan} from "./lib/staff-permissions"',
  );
  assert.equal(staffCan("admin", "support"), true);
  for (const role of [
    "loan_officer",
    "auditor",
    "account_officer",
    "cashier",
    "unknown",
  ])
    assert.equal(staffCan(role, "support"), false);
});

test("chat endpoints derive identity and tenant on the server, enforce origin and block staff/member reassignment", async () => {
  const state = {
    cookies: [],
    member: null,
    staff: null,
    platform: null,
    coop: null,
    calls: [],
  };
  globalThis.__support = state;
  const mocks = {
    "next/headers": `export async function cookies(){return {has:(k)=>globalThis.__support.cookies.includes(k)}}`,
    "next/server": `export const NextResponse={json:(data,init={})=>new Response(JSON.stringify(data),{...init,headers:{'Content-Type':'application/json',...init.headers}})}`,
    "@/lib/console/server": `export async function platformActor(){return globalThis.__support.platform} export async function cooperativeActor(){return globalThis.__support.coop}`,
    "@/lib/member-auth": `export async function getMemberSession(){return globalThis.__support.member}`,
    "@/lib/staff-auth": `export async function getStaffSession(){return globalThis.__support.staff}`,
    "@/lib/auth-actions": `export async function allowAuthRequest(){return true}`,
    "@/lib/supabase/server": `export function createAdminClient(){return {rpc:async(name,args)=>{globalThis.__support.calls.push(args);return {data:{id:'saved'}}},from(){const q={select:()=>q,eq:()=>q,maybeSingle:async()=>({data:{full_name:'Verified owner'}})};return q;}}}`,
    "@/lib/support-ai": `export async function supportAnswer(){throw Error('Unexpected AI')}`,
  };
  const out = await build({
    stdin: {
      contents:
        'export {supportHandlers,supportIdentity} from "./lib/support-chat"',
      loader: "ts",
      resolveDir: root,
    },
    bundle: true,
    write: false,
    platform: "node",
    format: "esm",
    tsconfig: root + "tsconfig.json",
    plugins: [
      {
        name: "support-mocks",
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
  const file =
    root + "node_modules/.support-api-" + crypto.randomUUID() + ".mjs";
  writeFileSync(file, out.outputFiles[0].text);
  try {
    const { supportHandlers, supportIdentity } = await import(
      pathToFileURL(file)
    );
    const req = (body, origin = "https://trustcoop.invalid") =>
      new Request("https://trustcoop.invalid/api/member/live-support", {
        method: "POST",
        headers: { Origin: origin, "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
    const member = supportHandlers("member");
    assert.equal((await member.POST(req({ action: "start" }))).status, 403);
    state.member = {
      memberId: crypto.randomUUID(),
      fullName: "Actual member",
      organizationId: crypto.randomUUID(),
    };
    assert.equal(
      (await member.POST(req({ action: "start" }, "https://evil.invalid")))
        .status,
      403,
    );
    assert.equal(
      (
        await member.POST(
          req({
            action: "assign",
            id: crypto.randomUUID(),
            targetId: crypto.randomUUID(),
          }),
        )
      ).status,
      403,
    );
    assert.equal(
      (
        await member.POST(
          req({
            action: "start",
            organizationId: "forged",
            senderName: "Imposter",
            agent: true,
          }),
        )
      ).status,
      200,
    );
    assert.equal(state.calls[0].p_actor, state.member.memberId);
    assert.equal(state.calls[0].p_org, state.member.organizationId);
    assert.equal(state.calls[0].p_name, "Actual member");
    assert.equal(state.calls[0].p_agent, false);
    state.member.requirePasswordChange = true;
    assert.equal(await supportIdentity("member"), null);
    state.member = null;
    state.staff = {
      role: "loan_officer",
      staffDbId: crypto.randomUUID(),
      fullName: "Staff",
      organizationId: crypto.randomUUID(),
    };
    assert.equal(await supportIdentity("staff"), null);
    state.staff.role = "admin";
    assert.equal(
      (await supportIdentity("staff")).org,
      state.staff.organizationId,
    );
    assert.equal(
      (
        await supportHandlers("staff").POST(
          req({
            action: "assign",
            id: crypto.randomUUID(),
            targetId: crypto.randomUUID(),
          }),
        )
      ).status,
      403,
    );
    state.cookies = ["member_session"];
    state.platform = { userId: crypto.randomUUID(), name: "Platform" };
    assert.equal(await supportIdentity("platform"), null);
    state.cookies = ["staff_session"];
    state.coop = {
      userId: crypto.randomUUID(),
      organizationId: crypto.randomUUID(),
    };
    assert.equal(await supportIdentity("cooperative"), null);
  } finally {
    unlinkSync(file);
    delete globalThis.__support;
  }
});
