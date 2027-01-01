import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { readFileSync } from "node:fs";

const source = (path) => readFileSync(path, "utf8");
async function bundle(contents, mocks = {}) {
  const result = await build({
    stdin: { contents, loader: "ts", resolveDir: process.cwd() },
    bundle: true,
    write: false,
    format: "esm",
    platform: "node",
    plugins: [
      {
        name: "dependencies",
        setup(b) {
          b.onResolve({ filter: /.*/ }, (a) =>
            a.path in mocks ? { path: a.path, namespace: "mock" } : undefined,
          );
          b.onLoad({ filter: /.*/, namespace: "mock" }, (a) => ({
            contents: mocks[a.path],
          }));
        },
      },
    ],
  });
  return import(
    "data:text/javascript;base64," +
      Buffer.from(result.outputFiles[0].contents).toString("base64")
  );
}
const {
  directoryResults,
  directoryCounts,
  memberName,
  memberDate,
  portalHref,
  applicationPathname,
} = await bundle(
  'export * from "./lib/member-directory"; export * from "./lib/portal-domains"',
);
const rows = [
  {
    id: "a",
    member_id: "M-15",
    full_name: "Zara Ali",
    phone: "+234 800 000 0123",
    status: "approved",
    created_at: "2026-01-01",
  },
  {
    id: "b",
    member_id: "M-16",
    first_name: "Ada",
    last_name: "Obi",
    email: "ada@example.invalid",
    phone: "08000000456",
    status: "pending",
    created_at: "2026-01-02",
  },
  { id: "c", member_id: "M-17", status: "rejected", created_at: "2026-01-03" },
];
test("directory supports local and international phones, names, codes, email and every recorded status", () => {
  const find = (q, s = "all", o = "newest") =>
    directoryResults(rows, q, s, o).map((r) => r.id);
  assert.deepEqual(find("08000000123"), ["a"]);
  assert.deepEqual(find("+234 800 000 0456"), ["b"]);
  assert.deepEqual(find(" ada   OBI "), ["b"]);
  assert.deepEqual(find("ADA@"), ["b"]);
  assert.deepEqual(find("m-17", "rejected"), ["c"]);
  assert.deepEqual(find("m-17", "pending"), []);
  assert.deepEqual(find("", "active"), ["a"]);
  assert.deepEqual(find(""), ["c", "b", "a"]);
  assert.deepEqual(find("", "all", "name"), ["b", "c", "a"]);
  assert.deepEqual(find("", "all", "oldest"), ["a", "b", "c"]);
  assert.equal(directoryCounts(rows).get("active"), 1);
  assert.equal(directoryCounts(rows).get("rejected"), 1);
  assert.equal(memberName(rows[2]), "M-17");
  assert.equal(memberDate("bad"), "Unavailable");
});
test("profiles are direct tenant links, with scoped member and loan queries and owner-only balances", () => {
  const host = "unity.coovantaos.com.ng",
    url = "/auth/cooperative/members/a/profile";
  assert.equal(portalHref(url, "https://" + host), "/members/a/profile");
  assert.equal(applicationPathname(host, "/members/a/profile"), url);
  const list = source("components/org/members-list.tsx");
  assert.match(list, /members\/\$\{m.id\}\/profile/);
  assert.doesNotMatch(list, /MoreHorizontal|View Details|fetch\(/);
  const profile = source("app/auth/cooperative/members/[id]/profile/page.tsx");
  assert.equal(profile.match(/\.eq\("organization_id", org\)/g)?.length, 2);
  assert.match(profile, /\.eq\("member_id", id\)/);
  assert.match(profile, /canEdit && status!=="pending" && \(\s*<Suspense/);
  assert.doesNotMatch(profile, /password_hash|bank_account_number/);
});
test("cooperative sidebar groups authorised pages only and opens current section", () => {
  const nav = source("components/cooperative/cooperative-nav.tsx");
  for (const title of [
    "Membership",
    "Wallet & payments",
    "Communications",
    "Staff & access",
  ])
    assert.ok(nav.includes('folder: "' + title + '"'));
  assert.match(nav, /visible.filter/);
  assert.match(nav, /children.some\(isActive\)/);
  assert.match(nav, /open=\{selected\}/);
  assert.match(nav, /children.length === 1/);
});
test("account changes reject unrelated cooperatives before accessing member records", async () => {
  const actor = 'async()=>({organizationId:"ours"})';
  const api = await bundle(
    `
 export {PUT,DELETE} from "./app/api/cooperative/members/[id]/route";
 export {POST as reject} from "./app/api/cooperative/members/[id]/reject/route";
 export {POST as suspend} from "./app/api/cooperative/members/[id]/suspend/route";
 `,
    {
      "@/lib/auth-actions":"export const allowAuthRequest=async()=>true",
      "@/lib/activity-sms":"export const sendActivitySMS=async()=>{}",
      "next/server": "export const NextResponse=Response",
      "@/lib/console/server": "export const cooperativeActor=" + actor,
      "@/lib/staff-owner": "export const staffOwner=" + actor,
      "@/lib/supabase/server":
        "export const createClient=()=>null,createAdminClient=()=>({from(){throw Error('Unexpected database access')}})",
      "@/lib/cooperative-wallet-snapshot":
        "export const memberWalletSnapshot=()=>null",
      "@/lib/member-savings-snapshot":
        "export const memberSavingsSnapshot=()=>null",
      "@/lib/programme-mode": "export const programmeMode=()=>null",
    },
  );
  for (const fn of Object.values(api)) {
    const response = await fn(
      { headers:new Headers({origin:"https://coop.invalid"}),url:"https://coop.invalid/api/test", json: async () => ({ organizationId: "elsewhere" }) },
      { params: Promise.resolve({ id: "a" }) },
    );
    assert.equal(response.status, 403);
  }
});
