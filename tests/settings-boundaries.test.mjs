import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
const root = new URL("../", import.meta.url).pathname;
async function bundle(entry, mocks = {}) {
  const result = await build({
    stdin: { contents: entry, resolveDir: root, loader: "ts" },
    bundle: true,
    write: false,
    platform: "node",
    format: "esm",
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
test("staff cannot initiate subscription checkout or authorise account generation",async()=>{
  const mocks={
    "next/server":next,
    "@/lib/console/server":"export const cooperativeActor=async()=>({isOwner:false,organizationId:'org'}),recordAdminEvent=async()=>{}",
    "@/lib/subscription-billing":"export const createSubscriptionQuote=()=>{},startSubscriptionCheckout=()=>{}",
    "@/lib/auth-actions":"export const allowAuthRequest=async()=>true",
    "@/lib/cooperative-wallet":"export const walletMode=async()=>{}",
    "@/lib/cooperative-account-setup":"export const ensureCooperativeAccount=async()=>{}",
    "@/lib/cooperative-receiving-account":"export const publicAccount=()=>{},accountProfile={},generateReceivingAccount=()=>{}",
    "@/lib/supabase/server":"export const createAdminClient=()=>{throw Error('unexpected access')}"
  };
  const billing=await bundle('export {POST} from "./app/api/cooperative/change-subscription/route"',mocks);
  const banking=await bundle('export {POST} from "./app/api/cooperative/wallet/receiving-account/route"',mocks);
  assert.equal((await billing.POST(request({action:"checkout",invoiceId:"1"}))).status,403);
  assert.equal((await banking.POST(request({consent:true,useRegisteredDetails:true}))).status,403);
});
