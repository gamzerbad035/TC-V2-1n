import { test } from "node:test";
import adminWorker from "../cloudflare/admin-worker.mjs";
import assert from "node:assert/strict";
import { build } from "esbuild";
const root = new URL("../", import.meta.url).pathname;
async function bundle(entry, mocks = {}) {
  const result = await build({
    stdin: { contents: entry, resolveDir: root, loader: "ts" },
    bundle: true,
    write: false,
    platform: "node",
    format: "esm",
    jsx: "automatic",
    banner:{js:'import {createRequire} from "node:module"; const require = createRequire(process.cwd()+"/package.json");'},
    tsconfig: root + "tsconfig.json",
    plugins: [
      {
        name: "boundaries",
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
      Buffer.from(result.outputFiles[0].text).toString("base64")
  );
}
const request=(body,revision)=>new Request("https://example.test/settings",{method:"PUT",
  headers:revision?{"x-settings-revision":revision}:{},body:JSON.stringify(body)});
const next="export const NextResponse=Response";
test("platform settings require MFA, exact fields and the revision currently stored", async t=>{
  const body={platform_name:"Cooperative",support_email:"owner@example.test",maintenance_notice:"",
    member_broadcasts_enabled:true,email_broadcasts_enabled:false};
  const s=globalThis.__platformEdit={actor:null,revision:"2026-12-29T12:30:00Z",writes:0};
  t.after(()=>delete globalThis.__platformEdit);
  const {PUT}=await bundle('export {PUT} from "./app/api/super_admin/console-settings/route"',{
    "next/server":next,
    "@/lib/console/server":"export const platformActor=async()=>globalThis.__platformEdit.actor, recordAdminEvent=async()=>{}",
    "@/lib/supabase/server":`export function createAdminClient(){
      const s=globalThis.__platformEdit;
      let rev,patch;
      const q={update:x=>{patch=x;return q},eq:(key,value)=>{if(key==='updated_at')rev=value;return q},select:()=>q,
        maybeSingle:async()=>{if(rev!==s.revision)return {data:null};s.writes++;s.revision=patch.updated_at;return {data:patch}}};
      return {from:()=>q}}`
  });
  const revision=s.revision;
  assert.equal((await PUT(request(body,revision))).status,403);
  s.actor={userId:"one"};
  assert.equal((await PUT(request(body))).status,409);
  assert.equal((await PUT(request({...body,role:"admin"},revision))).status,400);
  assert.equal((await PUT(request(body,revision))).status,200);
  assert.equal((await PUT(request(body,revision))).status,409);
  assert.equal(s.writes,1);
});
test("countdown and maintenance save through the Administrative proxy and reject stale tabs", async t => {
  const originalFetch = globalThis.fetch;
  const site = "https://coovantaos-access.coovantaos.workers.dev";
  const url = site + "/api/super_admin/console-settings";
  const state = globalThis.__proxiedSettings = {
    row: {
      platform_name: "Cooperative", support_email: "owner@example.test", maintenance_notice: "",
      member_broadcasts_enabled: true, email_broadcasts_enabled: false,
      countdown_enabled: true, maintenance_enabled: false,
      updated_at: "2026-12-15T10:03:27.149123+00:00",
    },
    writes: 0,
  };
  t.after(() => {
    globalThis.fetch = originalFetch;
    delete globalThis.__proxiedSettings;
  });
  const { GET, PUT, settingsRequest } = await bundle(
    'export {GET,PUT} from "./app/api/super_admin/console-settings/route"; export {settingsRequest} from "./lib/console/settings-request";',
    {
      "next/server": next,
      "@/lib/console/server": "export const platformActor=async()=>({userId:'owner'}),recordAdminEvent=async()=>{}",
      "@/lib/supabase/server": `export function createAdminClient(){
        const s=globalThis.__proxiedSettings;
        let revision,patch;
        const q={
          eq:(key,value)=>{if(key==='updated_at')revision=value;return q},
          select:()=>q, single:async()=>({data:s.row}),
          update:data=>{patch=data;return q},
          maybeSingle:async()=>{
            if(revision!==s.row.updated_at)return {data:null};
            const {updated_by,...row}=patch;
            s.writes++;
            s.row={...s.row,...row};
            return {data:{updated_at:row.updated_at}};
          }
        };
        return {from:()=>q}
      }`,
    },
  );
  globalThis.fetch = async (target,init) => {
    const req = new Request(target, {...init,duplex:"half"});
    assert.equal(req.headers.get("x-settings-revision"),null);
    return req.method==="GET" ? GET() : PUT(req);
  };
  const proxy = (init={}) => adminWorker.fetch(new Request(url, {
    ...init,headers:{...init.headers,origin:site,"cf-access-jwt-assertion":"fixture"}
  }),{ADMIN_PROXY_KEY:"a".repeat(64)});
  const read = async () => (await proxy()).json();
  const first = await read();
  const off = settingsRequest({...first.settings,countdown_enabled:false}, first.revision);
  assert.equal((await proxy(off)).status,200);
  const after = await read();
  assert.equal(after.settings.countdown_enabled,false);
  assert.equal(after.settings.maintenance_enabled,false);
  assert.notEqual(first.revision,after.revision);
  assert.equal((await proxy(off)).status,409);
  assert.equal((await proxy(settingsRequest({...after.settings,role:"admin"},after.revision))).status,400);
  assert.equal((await proxy(settingsRequest(after.settings,"invalid"))).status,409);
  assert.equal((await proxy(settingsRequest({...after.settings,countdown_enabled:true,maintenance_enabled:true},after.revision))).status,200);
  const final = await read();
  assert.equal(final.settings.countdown_enabled,true);
  assert.equal(final.settings.maintenance_enabled,true);
  assert.equal(Object.hasOwn(final.settings,"revision"),false);
  assert.equal(state.writes,2);
});

test("portal changes require a verified actor, a new address, current address and reason",async t=>{
  const s=globalThis.__portalEdit={actor:null,calls:[]};
  t.after(()=>delete globalThis.__portalEdit);
  const {PATCH}=await bundle('export {PATCH} from "./app/api/super_admin/organizations/[id]/portal/route"',{
    "next/server":next,
    "@/lib/console/server":"export const platformActor=async()=>globalThis.__portalEdit.actor",
    "@/lib/supabase/server":`export function createAdminClient(){
      const q={select:()=>q,eq:()=>q,maybeSingle:async()=>({data:{portal_subdomain:"unity"}})};
      return {from:()=>q,rpc:async(n,args)=>{globalThis.__portalEdit.calls.push(args);return {data:{success:true}}}}}`
  });
  const id=crypto.randomUUID();
  const edit=async patch=>(await PATCH(request({subdomain:"unity-new",previous:"unity",reason:"Approved correction",...patch}),{params:Promise.resolve({id})})).status;
  assert.equal(await edit({}),403);
  s.actor={userId:"verified"};
  assert.equal(await edit({previous:"outdated"}),409);
  assert.equal(await edit({subdomain:"unity"}),400);
  assert.equal(await edit({reason:""}),400);
  assert.equal(await edit({subdomain:"admin"}),400);
  assert.equal(s.calls.length,0);
  assert.equal(await edit({}),200);
  assert.deepEqual(s.calls,[{p_org:id,p_actor:"verified",p_subdomain:"unity-new",p_reason:"Approved correction"}]);
});
test("cooperative owners cannot take over managed payments or replace a linked live account with test keys",async t=>{
  const s=globalThis.__psGuard={owner:null,managed:true};
  t.after(()=>delete globalThis.__psGuard);
  const {POST}=await bundle('export {POST} from "./app/api/cooperative/paystack-settings/route"',{
    "@/lib/enrolment":"export const enrolment=async()=>({approved:true})",
    "next/server":next,
    "@/lib/staff-owner":"export const staffOwner=async()=>globalThis.__psGuard.owner",
    "@/lib/console/server":"export const recordAdminEvent=async()=>{}",
    "@/lib/cooperative-account-setup":"export const ensureCooperativeAccount=async()=>{throw Error('unexpected setup')}",
    "@/lib/supabase/server":`export function createAdminClient(){return {from:table=>{
      const q={select:()=>q,eq:()=>q,maybeSingle:async()=>({data:table==="paystack_settings"?
        {id:"ps",secret_key:"sk_live_fixture",public_key:"pk_live_fixture",managed_by_platform:globalThis.__psGuard.managed}:
        {id:"acct",mode:"live"}})};return q}}}`
  });
  const save=async extra=>(await POST(request({public_key:"pk_test_fixture",secret_key:"sk_test_fixture",is_enabled:true,...extra}))).status;
  assert.equal(await save({}),403);
  s.owner={userId:"owner",organizationId:"org"};
  assert.equal(await save({}),403);
  s.managed=false;
  assert.equal(await save({managed_by_platform:false}),403);
  assert.equal(await save({}),409);
});
test("an unfinished test claim never triggers generation or prevents live checkout",async t=>{
  const s=globalThis.__modeOwner={writes:0,allow:true};
  t.after(()=>delete globalThis.__modeOwner);
  const {POST}=await bundle('export {POST} from "./app/api/cooperative/paystack-settings/route"',{
    "@/lib/enrolment":"export const enrolment=async()=>({approved:true})",
    "next/server":next,
    "@/lib/staff-owner":"export const staffOwner=async()=>({userId:'owner',organizationId:'org'})",
    "@/lib/console/server":"export const recordAdminEvent=async()=>true",
    "@/lib/cooperative-wallet":"export const provider=async()=>{if(!globalThis.__modeOwner.allow) throw Error('invalid')}",
    "@/lib/supabase/server":`export function createAdminClient(){return {from:table=>{
      const s=globalThis.__modeOwner;let mode,writing=false;
      const q={select:()=>q,eq:(k,v)=>{if(k==="mode")mode=v;return q},update:()=>{writing=true;s.writes++;return q},
        maybeSingle:async()=>({data:writing?{id:"ps",updated_at:"now"}:table==="organizations"?{status:"active"}:table==="paystack_settings"?
          {id:"ps",secret_key:"sk_test_fixture",public_key:"pk_test_fixture",updated_at:"before"}:
          mode==="test"?{mode,status:"pending"}:null})};return q}}}`
  });
  const save=extra=>POST(request({public_key:"pk_live_fixture",secret_key:"sk_live_fixture",is_enabled:true,revision:"before",...extra}));
  assert.equal((await save({})).status,409);
  assert.equal((await save({confirm_mode:"live",revision:"stale"})).status,409);
  s.allow=false;
  assert.equal((await save({confirm_mode:"live"})).status,400);
  assert.equal(s.writes,0);
  s.allow=true;
  assert.equal((await save({confirm_mode:"live"})).status,200);
  assert.equal(s.writes,1);
});
test("shared transfers require current mode consent and never run for a stale wallet",async t=>{
  const s=globalThis.__modeConsent={count:0};
  t.after(()=>delete globalThis.__modeConsent);
  const {POST}=await bundle('export {POST} from "./app/api/cooperative/wallet/receiving-account/route"',{
    "next/server":next,
    "@/lib/console/server":"export const cooperativeActor=async()=>({isOwner:true,organizationId:'org'}), recordAdminEvent=async()=>true",
    "@/lib/cooperative-wallet":"export const walletMode=async()=> 'live'",
    "@/lib/cooperative-receiving-account":"export const currentReceivingAccount=()=>{},accountProfile={},generateReceivingAccount=()=>{}",
    "@/lib/cooperative-account-setup":"export const ensureCooperativeAccount=async(org,mode)=>{globalThis.__modeConsent.count++;return {org,mode}}",
    "@/lib/supabase/server":"export const createAdminClient=()=>({from:()=>({update:()=>({eq:()=>({})})})})"
  });
  const save=mode=>POST(request({useRegisteredDetails:true,consent:true,mode}));
  assert.equal((await save("test")).status,409);
  assert.equal((await save(undefined)).status,409);
  assert.equal(s.count,0);
  assert.deepEqual(await (await save("live")).json(),{org:"org",mode:"live"});
  assert.equal(s.count,1);
});

test("staff cannot initiate subscription checkout or authorise account generation",async()=>{
  const mocks={
    "next/server":next,
    "@/lib/console/server":"export const cooperativeActor=async()=>({isOwner:false,organizationId:'org'}),recordAdminEvent=async()=>{}",
    "@/lib/subscription-billing":"export const createSubscriptionQuote=()=>{},startSubscriptionCheckout=()=>{}",
    "@/lib/auth-actions":"export const allowAuthRequest=async()=>true",
    "@/lib/cooperative-wallet":"export const walletMode=async()=>{}",
    "@/lib/cooperative-account-setup":"export const ensureCooperativeAccount=async()=>{}",
    "@/lib/cooperative-receiving-account":"export const currentReceivingAccount=()=>{},accountProfile={},generateReceivingAccount=()=>{}",
    "@/lib/supabase/server":"export const createAdminClient=()=>{throw Error('unexpected access')}"
  };
  const billing=await bundle('export {POST} from "./app/api/cooperative/change-subscription/route"',mocks);
  const banking=await bundle('export {POST} from "./app/api/cooperative/wallet/receiving-account/route"',mocks);
  assert.equal((await billing.POST(request({action:"checkout",invoiceId:"1"}))).status,403);
  assert.equal((await banking.POST(request({consent:true,useRegisteredDetails:true}))).status,403);
});

test("Quick Guide links stay in the correct workspace and follow plan access",async()=>{
  const {render}=await bundle(`
    import {WorkspaceGuide} from "./components/shared/workspace-guide";
    import {createElement} from "react";
    import {renderToStaticMarkup} from "react-dom/server";
    export const render=(props)=>renderToStaticMarkup(createElement(WorkspaceGuide,{home:true,path:"",...props}));
  `,{
    "@/components/shared/navigation-link":"export default 'a'",
    "@/components/ui/button":"export const Button='button'",
    "@/components/ui/dialog":"export const Dialog='div', DialogContent='div', DialogTitle='h2', DialogDescription='p'"
  });
  const basic=render({role:"cooperative"});
  assert.match(basic,/Jump to a topic/);
  assert.match(basic,/Connect a payment provider/);
  assert.match(basic,/href="\/auth\/cooperative\/settings"/);
  assert.doesNotMatch(basic,/Reconcile your reports|Organise branches/);
  const paid=render({role:"cooperative",paid:true});
  assert.match(paid,/Reconcile your reports/);
  assert.doesNotMatch(paid,/Organise branches/);
  assert.match(render({role:"cooperative",paid:true,premium:true}),/Organise branches/);
  const member=render({role:"member"});
  assert.match(member,/Find a missing payment/);
  assert.match(member,/href="\/member\/profile"/);
  assert.doesNotMatch(member,/Connect a payment provider/);
});

test("administrative overview opens read-only and signals a missing administrator", async()=>{
  const {render}=await bundle(`
    import Page from "./app/auth/super_admin/organizations/[id]/page";
    import {renderToStaticMarkup} from "react-dom/server";
    export async function render(){
      return renderToStaticMarkup(await Page({params:Promise.resolve({id:"12345678-1234-4123-8123-123456789abc"})}));
    }`,{
    "next/navigation":"export const notFound=()=>{throw Error('unknown fixture')}, useRouter=()=>({})",
    "@/lib/console/page-access":"export const requirePlatformActor=async()=>({user:{}})",
    "@/components/owner/owner-nav":"export const OwnerNav=()=>null",
    "@/components/shared/navigation-link":"export default function Link({children}){return children}",
    "@/components/owner/cooperative-profile-editor":"export const CooperativeProfileEditor=()=> 'PROFILE_INPUT'",
    "@/components/owner/cooperative-payment-editor":"export const CooperativePaymentEditor=()=> 'PAYMENT_INPUT'",
    "@/components/owner/cac-review":"export const CacReview=()=>null",
    "@/lib/supabase/server":`export function createAdminClient(){return {from:table=>{
      const data=table==="organizations"?{id:"org",name:"Unity Society",cooperative_id:"COOP1",portal_subdomain:"unity",status:"pending"}:null;
      const q={select:()=>q,eq:()=>q,maybeSingle:async()=>({data}),count:0};
      return q;
    }}}`,
  });
  const html=await render();
  for(const word of ["Unity Society","No active administrator","Overview","Registration","Portal","Payments","Account support"])
    assert.ok(html.includes(word),word);
  assert.doesNotMatch(html,/portal-address|PROFILE_INPUT|PAYMENT_INPUT|<input/);
});
