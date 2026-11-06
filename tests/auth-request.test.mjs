import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
const result = await build({
  entryPoints: ["lib/auth-request.ts"],
  bundle: true,
  write: false,
  platform: "node",
  format: "esm",
});
const { authRequest } = await import(
  "data:text/javascript;base64," +
    Buffer.from(result.outputFiles[0].text).toString("base64")
);
test("sign-in transport never replays credentials or follows redirects and provides recoverable network errors", async () => {
  const original = globalThis.fetch;
  let calls = 0;
  try {
    globalThis.fetch = async (path, options) => {
      calls++;
      assert.equal(path, "/api/auth/cooperative-login");
      assert.equal(options.redirect, "error");
      assert.equal(options.credentials, "same-origin");
      assert.equal(options.cache, "no-store");
      return Response.json(
        { error: "Invalid Cooperative ID or password" },
        { status: 401 },
      );
    };
    const response = await authRequest("/api/auth/cooperative-login", {
      method: "POST",
      body: "fixture",
    });
    assert.equal(response.status, 401);
    assert.equal(
      (await response.json()).error,
      "Invalid Cooperative ID or password",
    );
    globalThis.fetch = async () => {
      calls++;
      throw new TypeError("Failed to fetch");
    };
    await assert.rejects(
      () => authRequest("/api/auth/cooperative-login", { method: "POST" }),
      /Unable to connect to sign-in/,
    );
    assert.equal(calls, 2);
    globalThis.fetch = async () => {
      throw new DOMException("timeout", "TimeoutError");
    };
    await assert.rejects(
      () => authRequest("/api/auth/cooperative-login", {}),
      /check your session/,
    );
    globalThis.fetch = async () =>
      new Response("<html>gateway error</html>", {
        status: 502,
        headers: { "content-type": "text/html" },
      });
    await assert.rejects(
      () => authRequest("/api/auth/cooperative-login", {}),
      /unexpected response/,
    );
    await assert.rejects(
      () => authRequest("https://other.example/api/login", {}),
      /Invalid sign-in request/,
    );
  } finally {
    globalThis.fetch = original;
  }
});

test("widget distinguishes failed challenges, blocked frames, clock issues and disabled keys", async () => {
  const result = await build({
    entryPoints: ["lib/turnstile-errors.ts"],
    bundle: true,
    write: false,
    platform: "node",
    format: "esm",
  });
  const { turnstileFailure } = await import(
    "data:text/javascript;base64," +
      Buffer.from(result.outputFiles[0].text).toString("base64")
  );
  assert.match(turnstileFailure("600010").message, /600010/);
  assert.doesNotMatch(turnstileFailure("600010").message, /connection|blocker/);
  assert.match(turnstileFailure("200500").message, /challenges.cloudflare.com/);
  assert.equal(turnstileFailure("400070").retryable, false);
  assert.equal(turnstileFailure("200100").retryable, false);
  assert.equal(turnstileFailure("110200").retryable, false);
});
