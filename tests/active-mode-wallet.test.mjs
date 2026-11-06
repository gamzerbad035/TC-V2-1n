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

test("wallet mode follows current server credentials and switches back to the live ledger when live keys are saved", async () => {
  const state = { key: "sk_test_fixture" };
  globalThis.__mode = state;
  const { walletMode } = await bundle(
    'export {walletMode} from "./lib/cooperative-wallet";',
    {
      "@/lib/supabase/server": `export function createAdminClient(){return {from(){const q={select:()=>q,eq:()=>q,maybeSingle:async()=>({data:{secret_key:globalThis.__mode.key}})};return q}}}`,
    },
  );
  try {
    assert.equal(await walletMode("org"), "test");
    state.key = "sk_live_fixture";
    assert.equal(await walletMode("org"), "live");
    state.key = "sk_test_fixture";
    assert.equal(await walletMode("org"), "test");
  } finally {
    delete globalThis.__mode;
  }
});
test("member transfers select the active-mode operation without trusting a supplied mode", async () => {
  const state = { mode: "test", calls: [] };
  globalThis.__modeTransfer = state;
  const { POST } = await bundle(
    'export {POST} from "./app/api/cooperative/wallet/transfer-to-member/route";',
    {
      "next/server": `export const NextResponse={json:(data,init)=>Response.json(data,init)}`,
      "@/lib/console/server": `export async function cooperativeActor(){return {organizationId:'org',userId:'owner'}}export async function recordAdminEvent(){return true}`,
      "@/lib/cooperative-wallet": `export const operationInput={safeParse:b=>({success:true,data:b})};export async function walletMode(){return globalThis.__modeTransfer.mode}`,
      "@/lib/supabase/server": `export function createAdminClient(){return {rpc:async(name,args)=>{globalThis.__modeTransfer.calls.push({name,args});return {data:{success:true,newBalance:50}}}}}`,
    },
  );
  const request = () =>
    new Request("https://example.invalid/api", {
      method: "POST",
      body: JSON.stringify({
        requestId: crypto.randomUUID(),
        memberId: crypto.randomUUID(),
        amount: 10,
        description: "Member transfer",
        mode: "live",
      }),
    });
  try {
    assert.equal((await POST(request())).status, 200);
    assert.equal(state.calls[0].name, "test_cooperative_operation");
    state.mode = "live";
    assert.equal((await POST(request())).status, 200);
    assert.equal(state.calls[1].name, "cooperative_wallet_operation");
    assert.equal(state.calls[0].args.p_org, "org");
  } finally {
    delete globalThis.__modeTransfer;
  }
});
