import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";

test("MFA submissions ignore expired browser challenges and require native AAL2", async () => {
  const state = { calls: [], error: null, aal: "aal2", sessions: 0 };
  globalThis.__mfaRegression = state;
  const mocks = {
    "@/lib/console/server": `export const recordAdminEvent=async()=>{}`,
    "next/server": `export const NextResponse = {json: (body, options) => Response.json(body, options)}`,
    "@/lib/auth-actions": `export const allowAuthRequest = async () => true`,
    "@/lib/super-admin-auth": `export const createSuperAdminSession = async () => {globalThis.__mfaRegression.sessions++}`,
    "@/lib/supabase/server": `
      export const createClient = async () => ({auth:{
        getUser: async () => ({data:{user:{id:'owner',email:'owner@example.invalid'}}}),
        mfa: {
          challengeAndVerify: async (args) => {const s=globalThis.__mfaRegression;s.calls.push(args);return {error:s.error}},
          getAuthenticatorAssuranceLevel: async () => ({data:{currentLevel:globalThis.__mfaRegression.aal}})
        }
      }});
      export function createAdminClient(){const q={select:()=>q,eq:()=>q,maybeSingle:async()=>({data:{id:'owner'}})};return {from:()=>q,rpc:async()=>({data:0})}}
    `,
  };
  const result = await build({
    entryPoints: ["app/api/super_admin/verify-mfa/route.ts"],
    absWorkingDir: new URL("../", import.meta.url).pathname,
    bundle: true,
    write: false,
    platform: "node",
    format: "esm",
    plugins: [
      {
        name: "boundaries",
        setup(b) {
          b.onResolve({ filter: /.*/ }, (a) =>
            a.path in mocks ? { path: a.path, namespace: "mock" } : null,
          );
          b.onLoad({ filter: /.*/, namespace: "mock" }, (a) => ({
            contents: mocks[a.path],
          }));
        },
      },
    ],
  });
  const { POST } = await import(
    "data:text/javascript;base64," +
      Buffer.from(result.outputFiles[0].text).toString("base64")
  );
  const submit = () =>
    POST(
      new Request("http://localhost/api/super_admin/verify-mfa", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          factorId: "factor",
          challengeId: "expired-browser-challenge",
          code: "123456",
        }),
      }),
    );
  state.error = { code: "mfa_verification_failed" };
  assert.equal((await submit()).status, 401);
  assert.equal(state.sessions, 0);
  state.error = null;
  state.aal = "aal1";
  assert.equal((await submit()).status, 403);
  assert.equal(state.sessions, 0);
  state.aal = "aal2";
  assert.equal((await submit()).status, 200);
  assert.equal(state.sessions, 1);
  assert.deepEqual(
    state.calls,
    Array(3).fill({ factorId: "factor", code: "123456" }),
  );
  delete globalThis.__mfaRegression;
});

test("Supabase sends the CoovantaOS issuer for every authenticator setup", async () => {
  const { createClient } = await import("@supabase/supabase-js");
  const { outputFiles } = await build({
    entryPoints: ["lib/totp-enrollment.ts"],
    absWorkingDir: new URL("../", import.meta.url).pathname,
    bundle: true,
    write: false,
    platform: "node",
    format: "esm",
  });
  const { totpEnrollment } = await import(
    "data:text/javascript;base64," +
      Buffer.from(outputFiles[0].text).toString("base64")
  );
  const requests = [];
  const client = createClient("http://localhost:54321", "test-only", {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: {
      fetch: async (url, init) => {
        assert.equal(new URL(url).pathname, "/auth/v1/factors");
        assert.equal(init.method, "POST");
        requests.push(JSON.parse(init.body));
        return Response.json({
          id: "fixture",
          type: "totp",
          totp: { qr_code: "<svg/>" },
        });
      },
    },
  });
  for (const name of [
    "CoovantaOS administrator",
    "CoovantaOS cooperative administrator",
    "CoovantaOS staff account",
  ]) {
    const { error } = await client.auth.mfa.enroll(totpEnrollment(name));
    assert.ifError(error);
    assert.deepEqual(requests.shift(), {
      factor_type: "totp",
      friendly_name: name,
      issuer: "CoovantaOS",
    });
  }
});
