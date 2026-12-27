import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
const root = new URL("../", import.meta.url).pathname;
async function bundle(entry, mocks = {}) {
  const r = await build({
    stdin: { contents: entry, resolveDir: root, loader: "ts" },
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
      Buffer.from(r.outputFiles[0].text).toString("base64")
  );
}
test("browser Host matches even when Next binds to a different address; cross-site, scheme, port and forwarded-host bypasses fail", async () => {
  const { hasSameRequestOrigin: valid } = await bundle(
    `export * from './lib/request-origin'`,
  );
  const req = (
    headers,
    url = "http://127.0.0.1:41827/api/super_admin/announcements",
  ) => new Request(url, { method: "PATCH", headers });
  assert.equal(
    valid(req({ host: "localhost:41827", origin: "http://localhost:41827" })),
    true,
  );
  assert.equal(
    valid(req({ host: "127.0.0.1:41827", origin: "http://127.0.0.1:41827" })),
    true,
  );
  assert.equal(
    valid(req({ host: "localhost:41827", origin: "http://evil.test" })),
    false,
  );
  assert.equal(
    valid(req({ host: "localhost:41827", origin: "http://localhost:3000" })),
    false,
  );
  assert.equal(
    valid(req({ host: "localhost:41827", origin: "https://localhost:41827" })),
    false,
  );
  assert.equal(valid(req({ host: "localhost:41827", origin: "null" })), false);
  assert.equal(
    valid(
      req({
        host: "localhost:41827",
        origin: "http://evil.test",
        "x-forwarded-host": "evil.test",
      }),
    ),
    false,
  );
  assert.equal(
    valid(
      req({ host: "localhost:41827", origin: "http://localhost:41827/evil" }),
    ),
    false,
  );
  assert.equal(
    valid(
      req({ host: "localhost:41827/evil", origin: "http://localhost:41827" }),
    ),
    false,
  );
  assert.equal(valid(req({ host: "localhost:41827" })), true);
  assert.equal(
    valid(
      req(
        { host: "coovantaos.com.ng", origin: "https://coovantaos.com.ng" },
        "https://internal.vercel.app/api/member/foo",
      ),
    ),
    true,
  );
});
test("withdrawal is scoped, retry safe, works despite unavailable publication settings and never grants member publishing", async () => {
  const s = {
    actor: { userId: "owner", organizationId: null },
    rows: [
      {
        id: "11111111-1111-4111-8111-111111111111",
        scope: "platform",
        organization_id: null,
        status: "published",
      },
      {
        id: "22222222-2222-4222-8222-222222222222",
        scope: "members",
        organization_id: "org-a",
        status: "published",
      },
    ],
    events: 0,
    error: null,
  };
  globalThis.__withdraw = s;
  const mocks = {
    "next/server": `export const NextResponse={json:(body,opts)=>Response.json(body,opts)}`,
    "./server": `export const platformActor=async()=>globalThis.__withdraw.actor; export const cooperativeActor=async()=>globalThis.__withdraw.actor; export const consoleSettings=async()=>{throw Error('settings unavailable')};export const recordAdminEvent=async()=>{globalThis.__withdraw.events++}`,
    "@/lib/supabase/server": `export function createAdminClient(){let filters=[];let patch={};const q={update:p=>{patch=p;return q},eq:(k,v)=>{filters.push([k,v]);return q},select:()=>q,maybeSingle:async()=>{const s=globalThis.__withdraw;const row=s.rows.find(r=>filters.every(([k,v])=>r[k]===v));if(s.error)return {data:null,error:s.error};if(row)Object.assign(row,patch);return {data:row?{id:row.id}:null,error:null}}};return {from:()=>q}}`,
  };
  const { announcementsApi: api } = await bundle(
    `export * from './lib/console/announcements-api'`,
    mocks,
  );
  const patch = (body, scope = "platform") =>
    api(
      new Request(
        "http://localhost/api/" +
          (scope === "platform" ? "super_admin" : "cooperative") +
          "/announcements",
        {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        },
      ),
      scope,
    );
  const id = s.rows[0].id;
  assert.equal((await patch({ id })).status, 200);
  assert.equal(s.rows[0].status, "withdrawn");
  assert.equal((await patch({ id })).status, 200);
  assert.equal((await patch({ id: s.rows[1].id })).status, 404);
  assert.equal((await patch(null)).status, 400);
  assert.equal((await patch({ id: "invalid" })).status, 400);
  s.actor = { userId: "coop", organizationId: "org-b" };
  assert.equal((await patch({ id: s.rows[1].id }, "members")).status, 404);
  s.actor.organizationId = "org-a";
  assert.equal((await patch({ id: s.rows[1].id }, "members")).status, 200);
  assert.equal(s.rows[1].status, "withdrawn");
  s.error = { code: "PGRST000" };
  assert.equal((await patch({ id: s.rows[1].id }, "members")).status, 503);
  s.actor = null;
  assert.equal((await patch({ id })).status, 403);
  delete globalThis.__withdraw;
});
test("member dashboard preserves account data and marks partial failure when notices are unavailable", async () => {
  const { GET } = await bundle(
    `export {GET} from './app/api/member/dashboard/route'`,
    {
      "next/server": `export const NextResponse={json:(body,opts)=>Response.json(body,opts)}`,
      "@/lib/console/server": `export const visibleAnnouncements=async()=>{throw Error('notice outage')}`,
      "@/lib/member-auth": `export const getMemberSession=async()=>({memberId:'member-a',organizationId:'org-a'})`,
      "@/lib/public-member": `export const publicMember=m=>({id:m.id,full_name:m.full_name})`,
      "@/lib/supabase/server": `export function createAdminClient(){return {rpc:async()=>({data:{total_savings:50},error:null}),from(table){let data=table==='members'?{id:'member-a',full_name:'Member'}:table==='organizations'?{id:'org-a',name:'Cooperative'}:table==='member_wallets'?{id:'wallet',balance:10}:[];const result={data,error:null};const q={select:()=>q,eq:()=>q,in:()=>q,order:()=>q,limit:()=>q,single:async()=>result,maybeSingle:async()=>result,then:resolve=>resolve(result)};return q}}}`,
    },
  );
  const r = await GET();
  assert.equal(r.status, 200);
  const data = await r.json();
  assert.equal(data.partialError, true);
  assert.deepEqual(data.announcements, []);
  assert.equal(data.member.id, "member-a");
  assert.equal(data.wallet.balance, 10);
});
