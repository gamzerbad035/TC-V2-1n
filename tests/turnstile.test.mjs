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
  // Next.js enforces this marker during application builds; unit bundles run on Node.
  mocks = { "server-only": "", ...mocks };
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

test("Turnstile verifies action/hostname, rejects missing/expired/replayed tokens and fails closed on provider/config errors", async () => {
  const keys = [
    "TURNSTILE_SECRET_KEY",
    "NEXT_PUBLIC_TURNSTILE_SITE_KEY",
    "TURNSTILE_ENABLED",
  ];
  const before = Object.fromEntries(keys.map((k) => [k, process.env[k]]));
  const oldFetch = globalThis.fetch;
  try {
    for (const k of keys) delete process.env[k];
    const { guardTurnstile } = await bundle(
      'export {guardTurnstile} from "./lib/turnstile";',
      {
        "next/server": `export const after=()=>{};export const NextResponse={json:(data,init)=>Response.json(data,init)}`,
      },
    );
    const request = new Request("https://trustcoop.example/api/login");
    assert.equal(await guardTurnstile(request, undefined, "login"), null);
    process.env.TURNSTILE_ENABLED = "true";
    assert.equal((await guardTurnstile(request, "token", "login")).status, 503);
    process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY = "site";
    process.env.TURNSTILE_SECRET_KEY = "secret-fixture";
    assert.equal(
      (await guardTurnstile(request, undefined, "login")).status,
      400,
    );
    assert.equal(
      (await guardTurnstile(request, "x".repeat(2049), "login")).status,
      400,
    );
    let calls = 0,
      body;
    globalThis.fetch = async (url, options) => {
      calls++;
      body = JSON.parse(options.body);
      assert.equal(
        url,
        "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      );
      return Response.json({
        success: true,
        action: "login",
        hostname: "trustcoop.example",
      });
    };
    assert.equal(await guardTurnstile(request, "valid-token", "login"), null);
    assert.equal(calls, 1);
    assert.equal(body.response, "valid-token");
    assert.equal(body.secret, "secret-fixture");
    assert.equal(
      (await guardTurnstile(request, "token", "signup")).status,
      400,
    );
    assert.equal(
      (
        await guardTurnstile(
          new Request("https://other.example/api/login"),
          "token",
          "login",
        )
      ).status,
      400,
    );
    globalThis.fetch = async () =>
      Response.json({
        success: false,
        "error-codes": ["timeout-or-duplicate"],
      });
    assert.equal(
      (await guardTurnstile(request, "used-token", "login")).status,
      400,
    );
    globalThis.fetch = async () => {
      throw Error("network outage");
    };
    assert.equal((await guardTurnstile(request, "token", "login")).status, 503);
    delete process.env.TURNSTILE_SECRET_KEY;
    delete process.env.TURNSTILE_ENABLED;
    assert.equal((await guardTurnstile(request, "token", "login")).status, 503);
  } finally {
    globalThis.fetch = oldFetch;
    for (const k of keys) {
      if (before[k] === undefined) delete process.env[k];
      else process.env[k] = before[k];
    }
  }
});
test("cooperative registration rejects an unverified bot token before account creation", async () => {
  const prior = process.env.TURNSTILE_ENABLED;
  process.env.TURNSTILE_ENABLED = "true";
  try {
    const { POST } = await bundle(
      'export {POST} from "./app/api/cooperative/register/route";',
      {
        "next/server": `export const after=()=>{};export const NextResponse={json:(data,init)=>Response.json(data,init)}`,
        "@/lib/supabase/admin": `export function createAdminClient(){throw Error('Account creation must never run')}`,
        "@/lib/cooperative-email-code": `export async function registrationEmailVerified(){return true}export async function registrationPhoneVerified(){return true}export async function clearRegistrationEmail(){}`,
        "@/lib/cooperative-onboarding": `export async function beginCooperativeOnboarding(){throw Error('Checkout must not run')}`,
        "@/lib/email": `export const sendEmail=async()=>({success:true});export const emailTemplates={}`,
      },
    );
    const response = await POST(
      new Request("https://trustcoop.example/api/cooperative/register", {
        method: "POST",
        body: "{}",
      }),
    );
    assert.equal(response.status, 503);
    assert.match((await response.json()).error, /Security verification/);
  } finally {
    if (prior === undefined) delete process.env.TURNSTILE_ENABLED;
    else process.env.TURNSTILE_ENABLED = prior;
  }
});
