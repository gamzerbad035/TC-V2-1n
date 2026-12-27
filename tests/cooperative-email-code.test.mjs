import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { readFileSync, readdirSync, writeFileSync, unlinkSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
const root = new URL("../", import.meta.url).pathname;
async function bundle(entry, mocks = {}) {
  const r = await build({
    stdin: { contents: entry, resolveDir: root, loader: "ts" },
    bundle: true,
    write: false,
    platform: "node",
    format: "esm",
    banner: {
      js: 'import {createRequire} from "node:module"; const require=createRequire(import.meta.url);',
    },
    tsconfig: root + "tsconfig.json",
    jsx: "automatic",
    external: ["react", "react-dom/server", "react/jsx-runtime"],
    plugins: [
      {
        name: "staff-mocks",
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
    root +
    "node_modules/.cache-browser-" +
    Math.random().toString(36).slice(2) +
    ".mjs";
  writeFileSync(file, r.outputFiles[0].text);
  try {
    return await import(pathToFileURL(file).href);
  } finally {
    unlinkSync(file);
  }
}

test("registration code binds email and browser, expires, limits guesses and confirms only matching codes", async () => {
  const state = { jar: new Map(), sent: [], limited: false };
  globalThis.__emailCode = state;
  const prior = process.env.JWT_SECRET;
  process.env.JWT_SECRET =
    "fixture-email-signing-secret-at-least-32-characters";
  try {
    const mod = await bundle('export * from "./lib/cooperative-email-code";', {
      "@/lib/sms": `export function sendRegistrationPin(){throw Error('Unexpected SMS')} export function verifyOTP(){throw Error('Unexpected OTP')}`,
      "next/headers": `export async function headers(){return new Headers()} export async function cookies(){return {get:n=>globalThis.__emailCode.jar.has(n)?{value:globalThis.__emailCode.jar.get(n)}:undefined,set:(n,v,o)=>{globalThis.__emailCode.jar.set(n,v);globalThis.__emailCode.options=o}}}`,
      "@/lib/auth-actions": `export async function allowAuthRequest(){return !globalThis.__emailCode.limited}`,
      "@/lib/email": `export async function sendEmail(d){globalThis.__emailCode.sent.push(d);return {success:true}}`,
    });
    assert.equal(
      await mod.registrationEmailVerified("owner@example.invalid"),
      false,
    );
    await mod.sendRegistrationCode("owner@example.invalid");
    const mail = state.sent.at(-1);
    const code = mail.html.match(/>(\d{6})/)[1];
    assert.equal(state.options.httpOnly, true);
    assert.equal(state.options.sameSite, "lax");
    assert.ok(!state.jar.get("trustcoop_registration_email").includes(code));
    assert.equal(
      await mod.verifyRegistrationCode("other@example.invalid", code),
      false,
    );
    assert.equal(
      await mod.verifyRegistrationCode("owner@example.invalid", "000000"),
      false,
    );
    state.limited = true;
    assert.equal(
      await mod.verifyRegistrationCode("owner@example.invalid", code),
      false,
    );
    state.limited = false;
    assert.equal(
      await mod.verifyRegistrationCode("owner@example.invalid", code),
      true,
    );
    assert.equal(
      await mod.registrationEmailVerified("owner@example.invalid"),
      true,
    );
    assert.equal(
      await mod.registrationEmailVerified("other@example.invalid"),
      false,
    );
    assert.equal(
      await mod.verifyRegistrationCode("owner@example.invalid", code),
      false,
    );
    await mod.clearRegistrationEmail();
    assert.equal(
      await mod.registrationEmailVerified("owner@example.invalid"),
      false,
    );
    await mod.sendRegistrationCode("owner@example.invalid");
    const first = state.sent
      .at(-1)
      .html.match(/>(\d{6})/)[1];
    await mod.sendRegistrationCode("owner@example.invalid");
    const second = state.sent
      .at(-1)
      .html.match(/>(\d{6})/)[1];
    if (first !== second)
      assert.equal(
        await mod.verifyRegistrationCode("owner@example.invalid", first),
        false,
      );
    const { SignJWT } = await import("jose");
    const expired = await new SignJWT({
      email: "owner@example.invalid",
      verified: true,
    })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuer("trustcoop-registration")
      .setAudience("email-verification")
      .setExpirationTime(Math.floor(Date.now() / 1000) - 60)
      .sign(new TextEncoder().encode(process.env.JWT_SECRET));
    state.jar.set("trustcoop_registration_email", expired);
    assert.equal(
      await mod.registrationEmailVerified("owner@example.invalid"),
      false,
    );
  } finally {
    if (prior === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = prior;
    delete globalThis.__emailCode;
  }
});
test("registration emails escape applicant content and describe review without verification links", async () => {
  const { registrationOpenedEmail } = await bundle(
    'export * from "./lib/cooperative-registration-email";',
  );
  const d = registrationOpenedEmail(
    "<script>unsafe</script>",
    "COOP123",
    false,
  );
  assert.ok(!d.html.includes("<script>"));
  assert.ok(d.html.includes("24–48"));
  assert.match(d.html, /confirmed your subscription payment/);
  assert.match(d.paragraphs.join(" "), /confirmed your subscription payment/);
  assert.doesNotMatch(d.html, /Complete your subscription payment/);
  const simulated = registrationOpenedEmail("Unity","COOP123",false,undefined,true);
  assert.match(simulated.subject, /test registration/);
  assert.match(simulated.html, /No funds were collected/);
  assert.doesNotMatch(simulated.html, /confirmed your subscription payment/);
  assert.ok(!d.html.includes("/auth/confirm"));
  const trial = registrationOpenedEmail("Unity", "COOP321", true, "https://unity.coovantaos.com.ng/login");
  assert.match(trial.html, /seven-day trial is active/);
  assert.match(trial.html, /unity\.coovantaos\.com\.ng\/login/);
  assert.doesNotMatch(trial.html, /awaiting review|24–48/);
});
