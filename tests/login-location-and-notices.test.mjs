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
test("consented login locations are coarse, validated, time-bounded and never trusted as IP or authenticated identity", async () => {
  const { sanitizeSignInLocation: s, signInDetails } = await bundle(
    `export * from './lib/sign-in-location'`,
  );
  const now = Date.now();
  const location = {
    status: "granted",
    latitude: 6.524379,
    longitude: 3.379206,
    accuracy_m: 15,
    captured_at: new Date(now).toISOString(),
    ip_address: "evil",
    source: "trusted_proxy",
  };
  assert.deepEqual(s(location, now), {
    status: "granted",
    latitude: 6.52,
    longitude: 3.38,
    accuracy_m: 1500,
    captured_at: location.captured_at,
  });
  assert.equal(
    signInDetails({ signInLocation: location }).login_location.source,
    "browser_reported",
  );
  assert.equal(
    signInDetails({ signInLocation: location }).login_location.ip_address,
    undefined,
  );
  assert.equal(s({ ...location, latitude: 91 }, now).status, "unavailable");
  assert.equal(s({ ...location, latitude: "6.5" }, now).status, "unavailable");
  assert.equal(
    s({ ...location, accuracy_m: Infinity }, now).status,
    "unavailable",
  );
  assert.equal(
    s(
      { ...location, captured_at: new Date(now - 11 * 60000).toISOString() },
      now,
    ).status,
    "unavailable",
  );
  assert.equal(
    s(
      { ...location, captured_at: new Date(now + 5 * 60000).toISOString() },
      now,
    ).status,
    "unavailable",
  );
  assert.deepEqual(s({ status: "denied", latitude: 6.5 }), {
    status: "denied",
  });
  assert.deepEqual(s(undefined), { status: "not_requested" });
});
test("Basic cooperative audit exposes its sign-in security but strips unrelated advanced data and other event details", async () => {
  globalThis.__securityLogFilters = [];
  const { loadCooperativeActivity } = await bundle(
    `export * from './lib/cooperative-activity'`,
    {
      "@/lib/supabase/server": `export function createAdminClient(){const q={select:()=>q,eq:(k,v)=>{globalThis.__securityLogFilters.push([k,v]);return q},gte:()=>q,order:()=>q,limit:()=>q,then:resolve=>resolve({data:[{id:'login',event:'cooperative.login_failed',ip_address:'127.0.0.1',ip_source:'reported_header',user_agent:'browser',details:{login_location:{status:'denied'},private_detail:'never-expose'}},{id:'action',event:'settings.updated',ip_address:'127.0.0.1',user_agent:'browser',details:{private_detail:'never-expose'}}],error:null})};return {from:()=>q}}`,
    },
  );
  const data = await loadCooperativeActivity("org-a", "basic_monthly");
  assert.ok(
    globalThis.__securityLogFilters.some(
      ([k, v]) => k === "organization_id" && v === "org-a",
    ),
  );
  assert.equal(data.events[0].ip_address, "127.0.0.1");
  assert.deepEqual(data.events[0].details, {
    login_location: { status: "denied" },
  });
  assert.equal(data.events[0].user_agent, undefined);
  assert.equal(data.events[1].ip_address, undefined);
  assert.equal(data.events[1].details, undefined);
  delete globalThis.__securityLogFilters;
});
test("failed cooperative passwords are attributed only to the resolved cooperative, with sanitized optional location", async () => {
  const state = { events: [] };
  globalThis.__failedCoop = state;
  const { POST } = await bundle(
    `export {POST} from './app/api/auth/cooperative-login/route'`,
    {
      "next/server": `export const NextResponse={json:(b,o)=>Response.json(b,o)}`,
      "@/lib/auth-actions": `export const allowAuthRequest=async()=>true`,
      "@/lib/cooperative-access": `export const issueCooperativeLogin=async()=>{throw Error('must not grant a login')};export const cooperativeMfaSatisfied=async()=>false`,
      "@/lib/console/server": `export const recordAdminEvent=async(...args)=>globalThis.__failedCoop.events.push(args)`,
      "@/lib/supabase/server": `export const createClient=async()=>({auth:{signInWithPassword:async()=>({data:{user:null},error:{status:400}})}});export function createAdminClient(){const q={select:()=>q,eq:()=>q,order:()=>q,limit:async()=>({data:[{user_id:'owner',is_primary:true}],error:null}),maybeSingle:async()=>({data:{id:'org-a',name:'Coop',status:'active'},error:null})};return {from:()=>q,auth:{admin:{getUserById:async()=>({data:{user:{email:'owner@example.invalid'}}})}}}}`,
    },
  );
  const r = await POST(
    new Request("http://localhost/api/auth/cooperative-login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        cooperativeId: "COOP123",
        password: "incorrect",
        signInLocation: { status: "denied", latitude: 50 },
      }),
    }),
  );
  assert.equal(r.status, 401);
  const e = state.events[0];
  assert.equal(e[1].kind, "cooperative");
  assert.equal(e[1].organizationId, "org-a");
  assert.equal(e[1].userId, null);
  assert.equal(e[2], "cooperative.login_failed");
  assert.deepEqual(e[4].login_location, {
    status: "denied",
    source: "browser_reported",
  });
  delete globalThis.__failedCoop;
});
test("notice failures preserve successful sections and remain distinct from an empty feed", async () => {
  const state = { fail: true };
  globalThis.__noticeRetry = state;
  const { loadCooperativeNotices } = await bundle(
    `export * from './lib/cooperative-notices'`,
    {
      "@/lib/console/server": `export const visibleAnnouncements=async()=>{if(globalThis.__noticeRetry.fail)throw {code:'PGRST000'};return []};export const consoleSettings=async()=>({maintenance_notice:'Planned maintenance'})`,
    },
  );
  let d = await loadCooperativeNotices();
  assert.equal(d.failed, true);
  assert.equal(d.maintenanceNotice, "Planned maintenance");
  state.fail = false;
  d = await loadCooperativeNotices();
  assert.equal(d.failed, false);
  assert.deepEqual(d.announcements, []);
  delete globalThis.__noticeRetry;
});
test("cooperative MFA requires native identity, signed tenant login, active role and AAL2; failed verification is logged in that tenant", async () => {
  const s = {
    scope: "org-a",
    owner: true,
    aal: "aal2",
    error: null,
    calls: 0,
    events: [],
  };
  globalThis.__coopMfa = s;
  const { POST } = await bundle(
    `export {POST} from './app/api/auth/cooperative-mfa/route'`,
    {
      "next/server": `export const NextResponse={json:(b,o)=>Response.json(b,o)}`,
      "@/lib/auth-actions": `export const allowAuthRequest=async()=>true`,
      "@/lib/cooperative-access": `export const cooperativeLoginScope=async()=>globalThis.__coopMfa.scope`,
      "@/lib/console/server": `export const recordAdminEvent=async(...args)=>globalThis.__coopMfa.events.push(args)`,
      "@/lib/supabase/server": `export const createClient=async()=>({auth:{getUser:async()=>({data:{user:{id:'owner',email:'owner@example.invalid',email_confirmed_at:'2026-01-01'}},error:null}),mfa:{listFactors:async()=>({data:{totp:[{id:'factor',status:'verified'}]},error:null}),challengeAndVerify:async()=>{globalThis.__coopMfa.calls++;return {error:globalThis.__coopMfa.error}},getAuthenticatorAssuranceLevel:async()=>({data:{currentLevel:globalThis.__coopMfa.aal},error:null})}}});export function createAdminClient(){const q={select:()=>q,eq:()=>q,single:async()=>({data:{subscription_status:"active",subscription_end_date:"2099-01-01"},error:null}),maybeSingle:async()=>({data:globalThis.__coopMfa.owner?{id:'role'}:null,error:null})};return {from:()=>q}}`,
    },
  );
  const submit = () =>
    POST(
      new Request("http://localhost/api/auth/cooperative-mfa", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          factorId: "factor",
          code: "123456",
          signInLocation: { status: "denied" },
        }),
      }),
    );
  s.scope = null;
  assert.equal((await submit()).status, 401);
  assert.equal(s.calls, 0);
  s.scope = "org-a";
  s.owner = false;
  assert.equal((await submit()).status, 403);
  assert.equal(s.calls, 0);
  s.owner = true;
  s.error = { code: "mfa_verification_failed" };
  assert.equal((await submit()).status, 401);
  assert.equal(s.events[0][1].organizationId, "org-a");
  assert.equal(s.events[0][2], "login.mfa_failed");
  assert.equal(s.events[0][4].login_location.status, "denied");
  s.error = null;
  s.aal = "aal1";
  assert.equal((await submit()).status, 403);
  s.aal = "aal2";
  assert.equal((await submit()).status, 200);
  assert.equal(s.events.at(-1)[2], "login.success");
  delete globalThis.__coopMfa;
});
