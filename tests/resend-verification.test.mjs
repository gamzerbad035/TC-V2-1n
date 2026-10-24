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

for (const portal of ["member", "cooperative"]) {
  test(`${portal} resend checks eligibility and reports delivery/lookup failures without exposing account existence`, async () => {
    const state = (globalThis.__resend = {
      eligible: true,
      limited: false,
      lookupFailure: false,
      mailFailure: false,
      linkFailure: false,
      sent: 0,
      confirmed: false,
    });
    const route =
      portal === "member"
        ? "app/api/member/auth/resend-verification/route"
        : "app/api/auth/resend-verification/route";
    const { POST } = await bundle(`export {POST} from "./${route}"`, {
      "next/server": `export const NextResponse={json:(body,init)=>Response.json(body,init)}`,
      "@/lib/supabase/server": `export function createAdminClient(){const s=globalThis.__resend;const chain={async single(){return {data:{name:'Coop'},error:null}},select(){return this},eq(k,v){if(k==='member_id' && v!=='MEM123')s.eligible=false;return this},async maybeSingle(){return {data:s.eligible?{id:'member',user_id:'user',email:'a@example.com',email_verified:s.confirmed,password_changed:!s.manual,status:'active',organization_id:'org'}:null,error:s.lookupFailure?{}:null}}};return {from(){return chain},auth:{admin:{async getUserById(){return {data:{user:{email_confirmed_at:s.confirmed?'now':null}},error:s.lookupFailure?{}:null}},async generateLink(){return {data:{properties:{hashed_token:'safe-token'}},error:s.linkFailure?{}:null}}}}}}`,
      "@/lib/auth-actions": `export async function allowAuthRequest(){return !globalThis.__resend.limited}export async function sendMemberAction(member,purpose,setup){const s=globalThis.__resend;s.invitation={purpose,setup};if(s.mailFailure)throw Error('mail down');s.sent++}`,
      "@/lib/email": `export async function sendEmail(input){const s=globalThis.__resend;if(!s.mailFailure)s.sent++;return {success:!s.mailFailure}}`,
    });
    process.env.NEXT_PUBLIC_SITE_URL = "https://trustcoop.example";
    const request = (
      body = { email: " A@EXAMPLE.COM ", memberId: " mem123 " },
    ) =>
      POST(
        new Request("https://trustcoop.example/api/resend", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        }),
      );
    assert.equal((await request()).status, 200);
    assert.equal(state.sent, 1);
    state.confirmed = true;
    assert.equal((await request()).status, 200);
    assert.equal(state.sent, 1);
    state.confirmed = false;
    state.eligible = false;
    assert.deepEqual(await (await request()).json(), { success: true });
    assert.equal(state.sent, 1);
    state.eligible = true;
    state.mailFailure = true;
    assert.equal((await request()).status, 503);
    assert.equal(state.sent, 1);
    state.mailFailure = false;
    state.lookupFailure = true;
    assert.equal((await request()).status, 503);
    state.lookupFailure = false;
    state.limited = true;
    assert.equal((await request()).status, 429);
    assert.equal(state.sent, 1);
    state.limited = false;
    assert.equal(
      (await request({ email: "invalid", memberId: "MEM123" })).status,
      400,
    );
    if (portal === "cooperative") {
      state.linkFailure = true;
      assert.equal((await request()).status, 503);
      assert.equal(state.sent, 1);
    } else {
      assert.equal(
        (await request({ email: "a@example.com", memberId: " " })).status,
        400,
      );
    }
    if (portal === "member") {
      state.manual = true;
      assert.equal((await request()).status, 200);
      assert.equal(state.invitation.purpose, "reset");
      assert.equal(state.invitation.setup.memberId, "MEM123");
    }
    delete globalThis.__resend;
  });
}
