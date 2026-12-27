import test from "node:test";
import assert from "node:assert/strict";
import { ninjaClient, validFlow } from "../lib/ninja-server.mjs";
import { ninjaLink } from "../lib/ninja-url.mjs";
const prod = { VERCEL_ENV: "production", NINJA_SECRET_KEY: "sk_synthetic" };
const preview = {
  VERCEL_ENV: "preview",
  VERCEL_GIT_COMMIT_REF: "feat/ninja-member-kyc",
  NINJA_SANDBOX_SECRET_KEY: "sk_sandbox_synthetic",
};
test("Ninja keys are environment specific and redirects stay on the hosted KYC page", async () => {
  for (const env of [
    { ...prod, VERCEL_ENV: "preview" },
    { ...preview, VERCEL_GIT_COMMIT_REF: "main" },
    { ...prod, NINJA_SECRET_KEY: "sk_sandbox_wrong" },
    { ...preview, NINJA_SANDBOX_SECRET_KEY: "sk_wrong" },
  ])
    assert.equal(ninjaClient(env), null);
  for (const host of [
    "http://www.ninja.ng/kyc/?t=test",
    "https://foo@www.ninja.ng/kyc/?t=test",
    "https://www.ninja.ng.evil.example/kyc/?t=x",
    "https://www.ninja.ng/kyc/?t=x&redirect=abc",
    "https://www.ninja.ng/login?t=x",
  ])
    assert.throws(() => ninjaLink(host));
  await assert.rejects(ninjaClient(prod).smoke(), /Sandbox only/);
});
test("Synthetic NIN, strict hosted flow, reference and cancellation use the sandbox only", async (t) => {
  let calls = [],
    flow;
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    assert.equal(new URL(url).origin, "https://api.sandbox.ninja.boucloud.io");
    assert.equal(opts.headers.Authorization, "Bearer sk_sandbox_synthetic");
    assert.equal(opts.redirect, "error");
    const path = new URL(url).pathname,
      body = opts.body ? JSON.parse(opts.body) : null;
    calls.push(path);
    if (path === "/api/identity/identify") {
      assert.equal(body.idNumber, "77777777777");
      return Response.json({ verified: true });
    }
    if (path === "/api/flows" && !body) return Response.json([]);
    if (path === "/api/flows") {
      flow = { ...body, id: "vf_test", sandbox: true };
      return Response.json(flow);
    }
    if (path.endsWith("/links")) {
      assert.deepEqual(Object.keys(body.values).sort(), [
        "date_of_birth",
        "first_name",
        "last_name",
      ]);
      assert.equal(body.send_email, false);
      assert.equal(body.ttl_hours, 1);
      flow.ref = body.customer_ref;
      return Response.json({
        id: "vs_test",
        sandbox: true,
        url: "https://www.ninja.ng/kyc/?t=test",
        expires_at: new Date(Date.now() + 3600000),
        status: "pending",
      });
    }
    if (path.endsWith("/cancel")) return new Response(null, { status: 204 });
    return Response.json({
      id: "vs_test",
      flow_id: "vf_test",
      sandbox: true,
      customer_ref: flow.ref,
      status: "pending",
    });
  });
  await ninjaClient(preview).smoke();
  assert.equal(calls.at(-1), "/api/verifications/vs_test/cancel");
  for (const patch of [
    { selfie_required: false },
    { liveness_required: false },
    { global_aml: true },
    { rules: { ...flow.rules, fields: [] } },
    { id_types: ["bvn"] },
    { webhook_url: "https://other.invalid" },
  ])
    assert.equal(validFlow({ ...flow, ...patch }), false);
});
test("Provider results bind the session, customer, flow and environment and never trust browser status", async (t) => {
  const api = ninjaClient(prod),
    base = {
      id: "vs_one",
      flow_id: "vf_one",
      customer_ref: "ref",
      status: "completed",
      sandbox: false,
      outcome: "verified",
      id_type: "nin",
      face_score: 96,
      fields: ["first_name", "last_name", "date_of_birth"].map((field) => ({
        field,
        match: "exact",
        score: 1,
      })),
    };
  let change = {},
    count = 0;
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    count++;
    assert.equal(url, "https://api.ninja.boucloud.io/api/verifications/vs_one");
    assert.equal(opts.method, "GET");
    return Response.json({ ...base, ...change });
  });
  const run = (patch) => {
    change = patch;
    return api.status("vs_one", "vf_one", "ref");
  };
  for (const patch of [
    { id: "vs_two" },
    { flow_id: "vf_other" },
    { customer_ref: "different" },
    { sandbox: true },
    { sandbox: undefined },
    { id_type: "bvn" },
  ])
    await assert.rejects(run(patch));
  assert.equal(await run({}), "verified");
  for (const patch of [
    { outcome: "review" },
    { face_score: 70 },
    { fields: [] },
    { face_score: undefined },
    { liveness_score: 5 },
  ])
    assert.equal(await run(patch), "review");
  for (const outcome of [
    "mismatch",
    "not_found",
    "suspended",
    "liveness_failed",
    "face_mismatch",
    "underage",
  ])
    assert.equal(await run({ outcome }), "failed");
  assert.equal(await run({ status: "pending" }), "pending");
});
test("No automatic retries or secret response leakage on provider failure", async (t) => {
  let n = 0;
  t.mock.method(globalThis, "fetch", async () => {
    n++;
    return new Response("private", { status: 503 });
  });
  await assert.rejects(ninjaClient(prod).flow(), { message: "Ninja HTTP 503" });
  assert.equal(n, 1);
});

test("Production setup validates and reuses the flow without minting links or checking IDs", async (t) => {
  let flow = null;
  let creates = 0;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, "https://api.ninja.boucloud.io/api/flows");
    if (options.method === "GET") return Response.json(flow ? [flow] : []);
    creates++;
    flow = { ...JSON.parse(options.body), id: "vf_live", sandbox: false };
    return Response.json(flow);
  });
  const api = ninjaClient(prod);
  assert.equal(await api.flow(), "vf_live");
  assert.equal(await api.flow(), "vf_live");
  assert.equal(creates, 1);
  flow.liveness_required = false;
  await assert.rejects(api.flow(), /Flow mismatch/);
});
