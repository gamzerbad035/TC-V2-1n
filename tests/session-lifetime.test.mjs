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
test("absolute lifetime caps legacy long tokens and never extends shorter tokens", async () => {
  const m = await bundle("export * from './lib/session-lifetime'");
  const now = Date.now(),
    iat = Math.floor(now / 1000);
  assert.equal(m.SESSION_SECONDS, 43200);
  assert.equal(
    m.sessionDeadline({ iat, exp: iat + 7 * 86400 }),
    iat * 1000 + m.SESSION_MS,
  );
  assert.equal(
    m.sessionWithinLimit(
      { iat, exp: iat + 7 * 86400 },
      iat * 1000 + m.SESSION_MS,
    ),
    false,
  );
  assert.equal(
    m.sessionWithinLimit(
      { iat, exp: iat + 43200 },
      iat * 1000 + m.SESSION_MS - 1,
    ),
    true,
  );
  assert.equal(
    m.sessionWithinLimit({ iat, exp: iat + 60 }, iat * 1000 + 60000),
    false,
  );
  for (const p of [{}, { iat, exp: NaN }, { iat: iat + 100, exp: iat + 43200 }])
    assert.equal(m.sessionWithinLimit(p, now), false);
});
test("signed portal deadline rejects expired, tampered, and wrong audience grants", async () => {
  process.env.JWT_SECRET = "test-session-secret-with-more-than-32-characters";
  process.env.SUPER_ADMIN_JWT_SECRET =
    "test-platform-secret-with-more-than-32-characters";
  globalThis.__sessionJar = new Map();
  const m = await bundle(
    "export * from './lib/portal-session';export {SignJWT} from 'jose'",
    {
      "next/headers": `export async function headers(){return new Headers()} export const cookies=async()=>({get:n=>({value:globalThis.__sessionJar.get(n)})})`,
    },
  );
  const key = new TextEncoder().encode(process.env.JWT_SECRET),
    now = Math.floor(Date.now() / 1000);
  async function token(aud, iat, exp) {
    return new m.SignJWT({})
      .setProtectedHeader({ alg: "HS256" })
      .setIssuer("trustcoop")
      .setAudience(aud)
      .setIssuedAt(iat)
      .setExpirationTime(exp)
      .sign(key);
  }
  globalThis.__sessionJar.set(
    "member_session",
    await token("member", now, now + 7 * 86400),
  );
  assert.equal(
    (await m.portalSession("member")).expiresAt,
    (now + 43200) * 1000,
  );
  globalThis.__sessionJar.set(
    "member_session",
    await token("member", now - 43200, now + 3600),
  );
  assert.equal(await m.portalSession("member"), null);
  globalThis.__sessionJar.set(
    "member_session",
    await token("staff", now, now + 3600),
  );
  assert.equal(await m.portalSession("member"), null);
  globalThis.__sessionJar.set("member_session", "tampered");
  assert.equal(await m.portalSession("member"), null);
  delete globalThis.__sessionJar;
});
test("member recovery requires matching Member ID and email; ignores cooperative identifier and hides unknown accounts", async () => {
  const s = {
    member: { id: "id", email: "member@example.invalid" },
    sent: [],
    filters: [],
    fail: false,
  };
  globalThis.__recovery = s;
  const m = await bundle(
    "export * from './app/api/member/auth/forgot-password/route'",
    {
      "next/server": `export const NextResponse={json:(b,o)=>new Response(JSON.stringify(b),o)}`,
      "@/lib/auth-input": `export const normalizeEmail=e=>typeof e==='string'?e.trim().toLowerCase():''`,
      "@/lib/auth-actions": `export const allowAuthRequest=async()=>true;export async function sendMemberAction(m,p){if(globalThis.__recovery.fail)throw Error('provider');globalThis.__recovery.sent.push([m,p])}`,
      "@/lib/supabase/server": `export function createAdminClient(){const q={select:()=>q,eq:(k,v)=>{globalThis.__recovery.filters.push([k,v]);return q},maybeSingle:async()=>({data:globalThis.__recovery.member})};return {from:t=>{if(t!=='members')throw Error('wrong table');return q}}}`,
    },
  );
  const request = (b) =>
    new Request("https://example.invalid/api/member/auth/forgot-password", {
      method: "POST",
      body: JSON.stringify(b),
    });
  assert.equal(
    (
      await m.POST(
        request({ email: "member@example.invalid", cooperativeId: "COOP1" }),
      )
    ).status,
    400,
  );
  assert.equal(
    (
      await m.POST(
        request({
          email: " MEMBER@example.invalid ",
          memberId: " mem001 ",
          cooperativeId: "COOP1",
        }),
      )
    ).status,
    200,
  );
  assert.deepEqual(s.filters, [
    ["email", "member@example.invalid"],
    ["member_id", "MEM001"],
  ]);
  assert.equal(s.sent.length, 1);
  s.member = null;
  assert.equal(
    (
      await m.POST(
        request({ email: "unknown@example.invalid", memberId: "MEM999" }),
      )
    ).status,
    200,
  );
  assert.equal(s.sent.length, 1);
  s.member = { id: "id" };
  s.fail = true;
  assert.equal(
    (
      await m.POST(
        request({ email: "member@example.invalid", memberId: "MEM001" }),
      )
    ).status,
    503,
  );
  delete globalThis.__recovery;
});
test("open dashboard expires on server deadline, signs out and redirects; cleanup removes listeners", async () => {
  let effect,
    cleanup,
    timer,
    interval,
    requests = [],
    redirect;
  const saved = {
    window: globalThis.window,
    document: globalThis.document,
    fetch: globalThis.fetch,
    setTimeout: globalThis.setTimeout,
    clearTimeout: globalThis.clearTimeout,
    setInterval: globalThis.setInterval,
    clearInterval: globalThis.clearInterval,
  };
  const listeners = new Map();
  let left = 1200;
  globalThis.__timeoutEffect = (f) => (effect = f);
  globalThis.window = {
    addEventListener: (n, f) => listeners.set(n, f),
    removeEventListener: (n) => listeners.delete(n),
    location: { replace: (u) => (redirect = u) },
  };
  globalThis.document = {
    visibilityState: "visible",
    addEventListener: (n, f) => listeners.set(n, f),
    removeEventListener: (n) => listeners.delete(n),
  };
  globalThis.setTimeout = (f) => {
    timer = f;
    return 1;
  };
  globalThis.clearTimeout = () => {};
  globalThis.setInterval = (f) => {
    interval = f;
    return 2;
  };
  globalThis.clearInterval = () => {};
  globalThis.fetch = async (u, o) => {
    requests.push([u, o]);
    return {
      ok: true,
      json: async () => ({ expiresAt: 100000 + left, serverTime: 100000 }),
    };
  };
  try {
    const m = await bundle(
      "export * from './components/auth/session-timeout'",
      {
        react: `export const useEffect=f=>globalThis.__timeoutEffect(f)`,
        "next/navigation": `export const usePathname=()=>'/member/dashboard'`,
        "@/components/auth/portal-host": `export const useApplicationPathname=()=>'/member/dashboard'`,
      },
    );
    m.SessionTimeout();
    cleanup = effect();
    for (let i = 0; i < 8; i++) await Promise.resolve();
    assert.equal(typeof timer, "function");
    assert.equal(redirect, undefined);
    left = 0;
    await timer();
    assert.equal(requests.at(-1)[0], "/api/auth/sign-out");
    assert.equal(requests.at(-1)[1].method, "POST");
    assert.equal(redirect, "/member/login?expired=1");
    cleanup();
    assert.equal(listeners.size, 0);
  } finally {
    for (const [k, v] of Object.entries(saved)) globalThis[k] = v;
    delete globalThis.__timeoutEffect;
  }
});
