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

test("cooperative wallet snapshots use current server mode, preserve amounts and never mask read failures as zero", async () => {
  const state = {
    mode: "test",
    balance: "78901450.35",
    error: null,
    missing: false,
    reads: [],
  };
  globalThis.__walletSnapshot = state;
  const { cooperativeWalletSnapshot, memberWalletSnapshot } = await bundle(
    'export {cooperativeWalletSnapshot,memberWalletSnapshot} from "./lib/cooperative-wallet-snapshot"',
    {
      "@/lib/cooperative-wallet": `export async function walletMode(){return globalThis.__walletSnapshot.mode}`,
      "@/lib/supabase/server": `export function createAdminClient(){const s=globalThis.__walletSnapshot;return {rpc:async(name,args)=>{s.reads.push({name,args});return {data:s.missing?null:{balance:s.balance,total_deposits:100,member_wallet_funds:999999,entries:[]},error:s.error}},from(table){s.reads.push({table});const q={select:()=>q,eq:(k,v)=>{s.reads.push({k,v});return q},maybeSingle:async()=>({data:s.missing?null:{id:'wallet',balance:s.balance},error:s.error})};return q}}}`,
    },
  );
  try {
    let r = await cooperativeWalletSnapshot("org-a");
    assert.equal(r.wallet.balance, 78901450.35);
    assert.equal(r.mode, "test");
    assert.deepEqual(state.reads[0], {
      name: "test_wallet_summary",
      args: { p_org: "org-a", p_member: null },
    });
    assert.equal(
      state.reads.some((x) => x.table),
      false,
    );
    const memberSnapshot = await memberWalletSnapshot("org-a", "member-a");
    assert.equal(memberSnapshot.wallet.balance, 78901450.35);
    assert.equal(memberSnapshot.wallet.member_wallet_funds, undefined);
    assert.equal(state.reads.at(-1).args.p_member, "member-a");
    state.mode = "live";
    state.balance = "200.50";
    state.reads = [];
    r = await cooperativeWalletSnapshot("org-a");
    assert.equal(r.wallet.balance, 200.5);
    assert.equal(r.wallet.id, "wallet");
    assert.ok(
      state.reads.some((x) => x.k === "organization_id" && x.v === "org-a"),
    );
    assert.equal(
      state.reads.some((x) => x.name),
      false,
    );
    state.mode = "test";
    state.balance = 100;
    r = await cooperativeWalletSnapshot("org-a");
    assert.equal(r.wallet.balance, 100);
    state.error = { code: "PGRST000" };
    await assert.rejects(cooperativeWalletSnapshot("org-a"), /unavailable/);
    state.error = null;
    for (const bad of [null, undefined, "", NaN, Infinity, "invalid"]) {
      state.balance = bad;
      await assert.rejects(cooperativeWalletSnapshot("org-a"), /unavailable/);
    }
    state.missing = true;
    await assert.rejects(cooperativeWalletSnapshot("org-a"), /unavailable/);
    state.mode = "live";
    assert.equal((await cooperativeWalletSnapshot("org-a")).wallet.balance, 0);
  } finally {
    delete globalThis.__walletSnapshot;
  }
});

test("overview displays the current wallet amount and marks failed financial reads unavailable", async () => {
  const { CooperativeOverview } = await bundle(
    'export {CooperativeOverview} from "./components/dashboard/overview"',
    {
      "next/link": `import React from 'react';export const useLinkStatus=()=>({pending:false});export default function Link(p){return React.createElement('a',{href:p.href},p.children)}`,
    },
  );
  const props = {
    organization: {
      name: "Example cooperative",
      cooperative_id: "COOP-A",
      subscription_status: "active",
    },
    stats: {
      totalMembers: 3,
      activeLoans: 1,
      totalSavings: 10,
      pendingApplications: 0,
      pendingMembers: 0,
      walletBalance: 78901450.35,
    },
    recentMembers: [],
  };
  let html = renderToStaticMarkup(
    React.createElement(CooperativeOverview, props),
  );
  assert.match(html, /78,901,450\.35/);
  assert.match(html, /Member registrations/);
  assert.doesNotMatch(html, /auth\/cooperative\/(members\/new|invitations)/);
  const owner = renderToStaticMarkup(React.createElement(CooperativeOverview, { ...props, canInvite: true }));
  assert.equal(owner.match(/Invite members/g)?.length, 1);
  assert.equal(owner.match(/auth\/cooperative\/invitations/g)?.length, 1);
  assert.doesNotMatch(html, /super_admin|auth\/cooperative\/(staff|reports)/);
  const paid=renderToStaticMarkup(React.createElement(CooperativeOverview, {
    ...props,organization:{...props.organization,status:"active",subscription_plan:"standard_monthly",subscription_end_date:"2099-01-01"},
    stats:{...props.stats,activeMembers:2,pendingMembers:1}
  }));
  assert.match(paid,/67%/);
  assert.match(paid,/auth\/cooperative\/staff/);
  assert.match(paid,/auth\/cooperative\/reports/);
  html = renderToStaticMarkup(
    React.createElement(CooperativeOverview, {
      ...props,
      error: true,
      stats: { ...props.stats, walletBalance: null, totalSavings: null },
    }),
  );
  assert.equal((html.match(/Unavailable/g) || []).length, 2);
  assert.match(html, /Some data could not be loaded/);
});

test("overview page passes the shared balance through and preserves wallet failure instead of manufacturing zero", async () => {
  const s = { amount: 78901450.35, failed: false, props: null, tables: [] };
  globalThis.__overviewBalance = s;
  try {
    const { default: Page } = await bundle(
      'export {default} from "./app/auth/cooperative/page"',
      {
        "@/lib/cooperative-wallet-snapshot": `export async function cooperativeWalletSnapshot(id){if(id!=='org-a')throw Error('Wrong tenant');if(globalThis.__overviewBalance.failed)throw Error('Database unavailable');return {mode:"live",wallet:{balance:globalThis.__overviewBalance.amount}}}`,
        "@/lib/admin-auth": `export async function getAdminSession(){return {organizationId:'org-a',userId:'owner'}}`,
        "@/lib/supabase/server": `export async function createClient(){return {auth:{getUser:async()=>({data:{user:{id:'owner'}}})}}}export function createAdminClient(){return {from(table){globalThis.__overviewBalance.tables.push(table);const q={select:()=>q,eq:(col,v)=>{if(col==="organization_id"&&v!=="org-a")throw Error("Incorrect scope");return q},gte:()=>q,range:()=>q,or:()=>q,in:()=>q,order:()=>q,limit:()=>q,maybeSingle:async()=>({data:{id:'org-a',name:'Cooperative'},error:null}),then:resolve=>resolve({data:[],count:3,error:null})};return q}}}`,
        "@/lib/cooperative-notices": `export async function loadCooperativeNotices(){return {announcements:[],failed:false}}`,
        "@/components/cooperative/payout-activity": `export function PayoutActivity(){return null}`,
        "@/components/marketing/offers": `export function Promotions(){return null}`,
        "@/components/cooperative/service-notices": `export function ServiceNotices(){return null}`,
        "@/components/cooperative/registration-link-display": `export function RegistrationLinkDisplay(){return null}`,
        "@/components/cooperative/cooperative-nav": `export function CooperativeNav(){return null}`,
        "@/components/dashboard/overview": `export function CooperativeOverview(props){globalThis.__overviewBalance.props=props;return null}`,
        "@/components/shared/navigation-link": `export default function Link({children}){return children}`,
        "next/navigation": `export function redirect(){throw Error('Unexpected redirect')}`,
      },
    );
    renderToStaticMarkup(await Page());
    assert.equal(s.props.stats.walletBalance, 78901450.35);
    assert.match(renderToStaticMarkup(s.props.notices), /Open payment guide/);
    assert.equal(s.props.error, false);
    assert.equal(s.tables.includes("cooperative_wallets"), false);
    s.failed = true;
    renderToStaticMarkup(await Page());
    assert.equal(s.props.stats.walletBalance, null);
    assert.equal(s.props.error, true);
  } finally {
    delete globalThis.__overviewBalance;
  }
});

test("member dashboard and wallet API use the same scoped balance and selected transaction history", async () => {
  const s = { mode: "test", balance: 567.89, failed: false, scope: [] };
  globalThis.__memberSnapshot = s;
  const mocks = {
    "@/lib/cooperative-wallet-snapshot": `export async function memberWalletSnapshot(org,member){const s=globalThis.__memberSnapshot;s.scope.push([org,member]);if(s.failed)throw Error('Unavailable');return {mode:s.mode,wallet:{id:'wallet',balance:s.balance,transactions:[{id:'entry',reference:'selected-ref',amount:5,transaction_type:'deposit',status:'completed',direction:'credit'}]}}}export const snapshotTransactions=w=>w.transactions.map(x=>({...x,reference_number:x.reference,metadata:{direction:x.direction}}));`,
    "@/lib/member-auth": `export async function getMemberSession(){return {memberId:'member-a',organizationId:'org-a'}}`,
    "@/lib/console/server": `export async function visibleAnnouncements(){return []}`,
    "@/lib/supabase/server": `export function createAdminClient(){return {rpc:async(name)=>({data:name==="member_pending_deposits"?5000:{personal_savings:0,programme_savings:0},error:null}),from(table){const data=table==='members'?{id:'member-a',organization_id:'org-a',full_name:'Member'}:table==='organizations'?{id:'org-a',name:'Cooperative'}:table==='paystack_settings'?{is_enabled:true,managed_by_platform:true}:table==='transactions'?Array.from({length:21},(_,i)=>({status:i===20?'pending':'completed',reference_number:'ref'+i,amount:5000,transaction_type:'deposit'})):[];let rows=data;const q={select:()=>q,eq:(k,v)=>{if(k==='reference_number')rows=rows.filter(t=>t.reference_number===v);return q},in:()=>q,order:()=>q,range:(a,b)=>{rows=rows.slice(a,b+1);return q},limit:()=>q,single:async()=>({data,error:null}),maybeSingle:async()=>({data,error:null}),then:resolve=>resolve({data:rows,error:null})};return q}}}`,
    "next/server": `export const NextResponse={json:(b,o)=>Response.json(b,o)}`,
  };
  try {
    const dashboard = await bundle(
        'export {GET} from "./app/api/member/dashboard/route"',
        mocks,
      ),
      wallet = await bundle(
        'export {GET} from "./app/api/member/wallet/route"',
        mocks,
      );
    let d = await (await dashboard.GET()).json(),
      w = await (await wallet.GET(new Request("https://example.test/api/member/wallet"))).json();
    assert.equal(d.wallet.balance, 567.89);
    assert.equal(w.wallet.balance, d.wallet.balance);
    assert.equal(d.transactions[0].reference_number, "selected-ref");
    assert.equal(w.transactions[0].reference_number, "selected-ref");
    assert.equal(w.publicKey, null);
    for (const scope of s.scope) assert.deepEqual(scope, ["org-a", "member-a"]);
    s.mode = "live";
    s.balance = 10;
    d = await (await dashboard.GET()).json();
    w = await (await wallet.GET(new Request("https://example.test/api/member/wallet"))).json();
    assert.equal(d.wallet.balance, 10);
    assert.equal(w.wallet.balance, 10);
    assert.equal(w.transactions.length,20);
    assert.equal(w.hasMore,true);
    assert.equal(w.pendingBalance,5000);
    for(const suffix of ["?page=2","?reference=ref20"]){
      const page=await (await wallet.GET(new Request("https://example.test/api/member/wallet"+suffix))).json();
      assert.equal(page.transactions.length,1);
      assert.equal(page.transactions[0].status,"pending");
      assert.equal(page.hasMore,false);
      assert.equal(page.pendingBalance,5000);
    }
    s.failed = true;
    d = await (await dashboard.GET()).json();
    assert.equal(d.wallet, null);
    assert.equal(d.sections.wallet, false);
    assert.equal(d.partialError, true);
    assert.equal((await wallet.GET(new Request("https://example.test/api/member/wallet"))).status, 500);
  } finally {
    delete globalThis.__memberSnapshot;
  }
});

test("registration totals use Lagos day and month boundaries across a year change",async()=>{
  const {registrationSeries,addRegistrations}=await bundle('export * from "./lib/registration-series"');
  const now=Date.parse("2026-12-31T23:30:00Z");
  const counts=addRegistrations(registrationSeries(now),[
    "2026-12-31T22:59:59Z","2026-12-31T23:00:00Z","2026-06-30T23:00:00Z",
    "2026-06-30T22:59:59Z","2027-01-01T15:00:00Z","invalid",
  ].map(created_at=>({created_at})),now);
  assert.deepEqual(counts.days.map(b=>b.count),[0,0,0,0,0,1,1]);
  assert.deepEqual(counts.months.map(b=>b.count),[1,0,0,0,0,1,1]);
  assert.equal(counts.months.at(-1).label,"Jan");
});

test("member overview keeps CoovantaOS and cooperative identity, personal savings routes and unavailable balances distinct", async () => {
  const { Page } = await bundle(
    'export {default as Page} from "./app/member/dashboard/page"',
    {
      "@/components/auth/portal-host":
        'export const useApplicationPathname=()=>"/member/dashboard",useCooperativePortal=()=>({name:"Sample Cooperative"})',
      "@/components/shared/navigation-link": 'export default "a"',
      "@/components/shared/page-loading": "export const PageLoading=()=>null",
      "@/lib/auth-feedback": "export const queueAuthNotice=()=>{}",
      "next/navigation": "export const useRouter=()=>({})",
      swr: "export default function useSWR(){return {data:globalThis.__memberOverview}}",
    },
  );
  const data = {
    member: { full_name: "Amina Bello", member_id: "MEM642", status: "active" },
    organization: { name: "Sample Cooperative" },
    wallet: { balance: 10004.33 },
    totals: {
      personal_savings: 300,
      programme_savings: 100,
      outstanding_loans: 0,
      active_loans: 0,
      pending_applications: 0,
    },
    loans: [],
    applications: [],
    announcements: [],
    transactions: [],
  };
  globalThis.__memberOverview = data;
  try {
    const html = renderToStaticMarkup(React.createElement(Page));
    assert.match(html, /CoovantaOS member overview/);
    assert.match(html, /Member identity/);
    assert.match(html, /coovantaos-mark\.png/);
    assert.doesNotMatch(html, /trustcoop/i);
    assert.match(html, /Sample Cooperative/);
    assert.match(html, /MEM642/);
    assert.match(html, /₦10,004\.33/);
    assert.match(html, /75%/);
    assert.match(html, /25%/);
    assert.match(html, /href="\/member\/savings\?tab=personal"/);
    assert.match(html, /href="\/member\/savings\?tab=programmes"/);
    assert.match(html, /href="\/member\/wallet\?fund=1"/);
    globalThis.__memberOverview = {
      ...data,
      wallet: null,
      totals: null,
      partialError: true,
      sections: { transactions: false },
    };
    const degraded = renderToStaticMarkup(React.createElement(Page));
    assert.match(degraded, /Unavailable/);
    assert.match(degraded, /Activity could not be loaded/);
    assert.doesNotMatch(degraded, /₦0\.00/);
  } finally {
    delete globalThis.__memberOverview;
  }
});

test("dashboard member deposits isolate live wallet credits and calculate test fees once", async () => {
  const { memberFunds } = await bundle(
    'export {memberFunds} from "./lib/dashboard-member-deposits"',
  );
  const date = "2027-01-02T07:18:00Z";
  const common = {
    member_id: "m1",
    organization_id: "coop",
    created_at: date,
    amount: "198.00",
    provider_fee: "2.00",
    wallet_id: "w1",
    status: "completed",
    transaction_type: "deposit",
  };
  const entries = {
    member_wallets: [{ id: "w1", member_id: "m1", organization_id: "coop" }],
    members: [
      {
        organization_id: "coop",
        id: "m1",
        full_name: "Sample member",
        member_id: "DEMO321456",
      },
    ],
    transactions: [
      { ...common, status: "pending" },
      { ...common, transaction_type: "transfer" },
      { ...common, wallet_id: "operating" },
      { ...common, organization_id: "other" },
      common,
    ],
    test_wallet_entries: [{ ...common, amount: 102, provider_fee: 2 }],
  };
  const reads = [];
  const db = {
    rpc(name, args) {
      assert.equal(name, "cooperative_funds_summary");
      assert.equal(args.p_org, "coop");
      return { data: { member_wallet_funds: 198 } };
    },
    from(table) {
      reads.push(table);
      let rows = entries[table];
      const q = {
        select: () => q,
        eq(k, v) {
          rows = rows.filter((r) => r[k] === v);
          return q;
        },
        not(k) {
          rows = rows.filter((r) => r[k] != null);
          return q;
        },
        in(k, v) {
          rows = rows.filter((r) => v.includes(r[k]));
          return q;
        },
        order: () => q,
        limit(n) {
          rows = rows.slice(0, n);
          return q;
        },
        then(resolve) {
          resolve({ data: rows });
        },
      };
      return q;
    },
  };
  const live = await memberFunds(db, "coop", {
    mode: "live",
    wallet: { balance: 0 },
  });
  assert.deepEqual(live, {
    balance: 198,
    deposits: [
      { name: "Sample member", code: "DEMO321456", date, net: 198, fee: 2 },
    ],
  });
  assert.ok(!reads.includes("test_wallet_entries"));
  reads.length = 0;
  const test = await memberFunds(db, "coop", {
    mode: "test",
    wallet: { member_wallet_funds: 100 },
  });
  assert.equal(test.balance, 100);
  assert.equal(test.deposits[0].net, 100);
  assert.deepEqual(reads, ["test_wallet_entries", "members"]);
  entries.transactions = Array(5).fill(common);
  assert.equal(
    (await memberFunds(db, "coop", { mode: "live", wallet: {} })).deposits
      .length,
    3,
  );
  const failed = await memberFunds(
    {
      ...db,
      rpc() {
        throw Error();
      },
      from() {
        throw Error();
      },
    },
    "coop",
    { mode: "live", wallet: {} },
  );
  assert.deepEqual(failed, { balance: null, deposits: null });
});

test("dashboard shows member credit, fee and operating money separately without navigation", async () => {
  const { CooperativeOverview } = await bundle(
    'export {CooperativeOverview} from "./components/dashboard/overview"',
    {
      "next/link": `import React from 'react';export const useLinkStatus=()=>({pending:false});export default function Link(p){return React.createElement('a',{href:p.href},p.children)}`,
    },
  );
  const html = renderToStaticMarkup(
    React.createElement(CooperativeOverview, {
      organization: {
        name: "Demo",
        cooperative_id: "DEMO",
        subscription_status: "active",
      },
      stats: {
        totalMembers: 1,
        activeLoans: 0,
        totalSavings: 0,
        pendingMembers: 0,
        pendingApplications: 0,
        walletBalance: 0,
      },
      funds: {
        balance: 198,
        deposits: [
          {
            name: "Sample member",
            code: "DEMO321456",
            date: "2027-01-02T07:18:00Z",
            net: 198,
            fee: 2,
          },
        ],
      },
      recentMembers: [],
    }),
  );
  for (const term of [
    "Member wallets",
    "Recent member deposits",
    "Sample member",
    "DEMO321456",
    "08:18 WAT",
    "+₦198.00",
    "₦200.00 paid · ₦2.00 fee",
    "Operating balance",
    "₦0.00",
    "/auth/cooperative/deposits",
  ])
    assert.ok(html.includes(term), term);
  assert.ok(
    html.indexOf("Recent member deposits") <
      html.indexOf("Member registrations"),
  );
});

test("cooperative preview filters before limiting, keeps open messages visible and excludes archived mail", async () => {
  const { PreviewMessages } = await bundle(
    'export {PreviewMessages} from "./components/cooperative/inbox-preview"',
    { "@/components/shared/navigation-link": "export default function Link(){return null}" },
  );
  const message = { date: "2027-01-02T07:15:00Z", category: "Security", body: "Message body" };
  const items = [
    { ...message, key: "hidden", archived: true, title: "Archived message" },
    ...Array.from({ length: 6 }, (_, i) => ({ ...message, key: String(i), title: "Read item " + i, seen: true })),
    { ...message, key: "new", title: "New sign-in" },
  ];
  const render = (props = {}) => renderToStaticMarkup(React.createElement(PreviewMessages, {
    items, onlyUnread: false, selected: "", onRead() {}, ...props,
  }));
  const all = render();
  assert.equal(all.match(/aria-expanded=/g)?.length, 6);
  assert.doesNotMatch(all, /Archived message|New sign-in/);
  const unread = render({ onlyUnread: true });
  assert.match(unread, /New sign-in/);
  assert.match(unread, /08:15 WAT/);
  assert.doesNotMatch(unread, /Archived message|Read item/);
  const read = items.map(m => ({ ...m, seen: true }));
  const expanded = render({ onlyUnread: true, items: read, selected: "new" });
  assert.match(expanded, /aria-expanded="true"/);
  assert.match(expanded, /New sign-in/);
  assert.match(render({ onlyUnread: true, items: read }), /caught up/);
  assert.match(render({ items: [] }), /No messages yet/);
});
