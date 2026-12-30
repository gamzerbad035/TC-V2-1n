import { test } from "node:test";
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
import {existsSync,readFileSync} from "node:fs";
const post = data=>new Request("https://example.test/api",{method:"POST",headers:{"content-type":"application/json",origin:"https://example.test"},body:JSON.stringify(data)});
test("all member menu destinations and their literal API routes exist",()=>{
  const nav=readFileSync(root+"components/member/member-nav.tsx","utf8");
  const paths=Array.from(nav.matchAll(/href: "(\/member\/[\w-]+)"/g),m=>m[1]);
  assert.equal(paths.length,9);
  for(const path of paths){
    const page=root+"app"+path+"/page.tsx";
    assert.ok(existsSync(page),path);
    for(const [,api] of readFileSync(page,"utf8").matchAll(/["'](\/api\/member\/[\w/-]+)["'?]/g))
      assert.ok(existsSync(root+"app"+api+"/route.ts"),api);
  }
});
test("member numbers require consent, current mode and exact provider ownership, never a local number",async t=>{
  const prior=process.env.VERCEL_ENV;
  const state=globalThis.__number={enabled:true,calls:0,code:"CUS_other",patches:[]};
  t.after(()=>{delete globalThis.__number;if(prior===undefined)delete process.env.VERCEL_ENV;else process.env.VERCEL_ENV=prior});
  process.env.VERCEL_ENV="production";
  const {POST}=await bundle('export {POST} from "./app/api/member/virtual-account/route"',{
    "@/lib/member-auth":"export const getMemberSession=async()=>({organizationId:'org',memberId:'member',status:'active'})",
    "@/lib/auth-actions":"export const allowAuthRequest=async()=>true",
    "@/lib/cooperative-receiving-account":"export const keyFingerprint=()=> 'fingerprint'",
    "@/lib/cooperative-wallet":`export const paymentSettings=async()=>({secret_key:'sk_live_fixture'}),findPaystackCustomer=async()=>null;
      export async function provider(path){
        if(path==='customer')return {id:1,customer_code:'CUS_one',email:'fixture@example.invalid'};
        if(path.includes('?'))return [];
        return {id:2,active:true,assigned:true,currency:'NGN',account_number:'0123456789',account_name:'Test',bank:{name:'Fixture'},customer:{customer_code:globalThis.__number.code}}
      }`,
    "@/lib/supabase/server":`export function createAdminClient(){const s=globalThis.__number;return {
      rpc:async(name,args)=>{s.calls++;s.args=args;return {data:{id:"reservation",email:"fixture@example.invalid",first_name:"Test",last_name:"Member"}}},
      from(table){const q={select:()=>q,eq:()=>q,update(p){s.patches.push(p);return q},single:async()=>({data:{id:"reservation"}}),maybeSingle:async()=>({data:table==="paystack_settings"?{member_accounts_enabled:s.enabled}:null})};return q}
    }}`
  });
  assert.equal((await POST(post({consent:false}))).status,403);
  state.enabled=false;
  assert.equal((await POST(post({consent:true}))).status,403);
  state.enabled=true;
  process.env.VERCEL_ENV="preview";
  assert.equal((await POST(post({consent:true}))).status,409);
  process.env.VERCEL_ENV="production";
  assert.equal(state.calls,0);
  assert.equal((await POST(post({consent:true}))).status,409);
  assert.equal(state.patches.some(p=>p.account_number),false);
  state.code="CUS_one";
  const res=await POST(post({consent:true,memberId:"forged",org:"wrong"}));
  assert.equal((await res.json()).account.account_number,"0123456789");
  assert.equal(state.args.p_member,"member");
  assert.equal(state.args.p_org,"org");
});
test("a test screen or stale managed connection can never submit a live payout",async()=>{
  const {POST}=await bundle('export {POST} from "./app/api/cooperative/wallet/withdraw/route"',{
    "next/server":"export const NextResponse=Response",
    "@/lib/activity-sms":"export const sendActivitySMS=async()=>{}",
    "@/lib/console/server":"export const cooperativeActor=async()=>({organizationId:'org'}),recordAdminEvent=()=>{}",
    "@/lib/supabase/server":"export const createAdminClient=()=>({})",
    "@/lib/cooperative-wallet":"export const operationInput={safeParse:data=>({success:true,data})},paymentSettings=async()=>({secret_key:'sk_live_fixture',managed_by_platform:true}),provider=async()=>{throw Error('no external calls')}"
  });
  const values={requestId:crypto.randomUUID(),bankCode:"000",accountNumber:"0000000000",amount:100};
  assert.equal((await POST(post({...values,mode:"test",managed:true}))).status,409);
  assert.equal((await POST(post({...values,mode:"live",managed:false}))).status,409);
});

test("verified dedicated deposits credit only the provider-confirmed member and reject reassignment",async t=>{
 const s=globalThis.__deposit={ledger:[],dva:"provider-1"};
 t.after(()=>delete globalThis.__deposit);
 const {processBankWebhook}=await bundle('export {processBankWebhook} from "./lib/paystack-bank-webhook"',{
   "next/server":"export const NextResponse=Response",
   "@/lib/activity-sms":"export const sendActivitySMS=async()=>{}",
   "@/lib/paystack-checkout-settlement":"export const settleVerifiedCheckout=()=>{throw Error()}",
   "@/lib/paystack-signature":"export const validPaystackSignature=()=>true",
   "@/lib/cooperative-receiving-account":"export const keyFingerprint=()=> 'merchant'",
   "@/lib/cooperative-wallet":`export async function provider(path){
     if(path.startsWith("transaction")) return {channel:"dedicated_nuban",status:"success",domain:"live",currency:"NGN",amount:500000,fees:2500,id:45,reference:"reference",authorization:{receiver_bank_account_number:"0123456789"},customer:{customer_code:"CUS_one"}};
     if(path.startsWith("customer")) return {id:1};
     return [{id:globalThis.__deposit.dva,currency:"NGN",assigned:true,active:true,account_number:"0123456789",customer:{customer_code:"CUS_one"}}];
   }`,
   "@/lib/supabase/server":`export function createAdminClient(){return {
      rpc:async(name,args)=>{globalThis.__deposit.ledger.push(args);return {data:"receipt"}},
      from(table){
       const filters={};
       const q={select:()=>q,eq(k,v){filters[k]=v;return q},maybeSingle:async()=>{
        if(filters.organization_id!=="org")throw Error();
        if(table==="paystack_settings")return {data:{secret_key:"sk_live_fixture"}};
        if(table==="cooperative_receiving_accounts")return {data:null};
        if(table==="member_deposit_accounts"&&filters.customer_code==="CUS_one"&&filters.account_number==="0123456789"&&filters.key_fingerprint==="merchant")return {data:{member_id:"member",provider_account_id:"provider-1"}};
        if(table==="members"&&filters.id==="member")return {data:{id:"member",organization_id:"org",status:"active"}};
        throw Error();
       }};return q;
      }
   }}`
 });
 const send=()=>processBankWebhook(post({event:"charge.success",data:{id:45,reference:"reference",member_id:"forged"}}),"org");
 assert.equal((await send()).status,200);
 assert.equal(s.ledger[0].p_member,"member");
 assert.equal(s.ledger[0].p_amount-s.ledger[0].p_fee,4975);
 s.dva="provider-2";
 assert.equal((await send()).status,503);
 assert.equal(s.ledger.length,1);
});

test("manual verification accepts two distinct images only, strips metadata and binds the member session",async t=>{
 const old=process.env.VERCEL_ENV;process.env.VERCEL_ENV="production";
 const s=globalThis.__photos={calls:[]};
 t.after(()=>{delete globalThis.__photos;if(old===undefined)delete process.env.VERCEL_ENV;else process.env.VERCEL_ENV=old;});
 const sharp=(await import("sharp")).default;
 s.sharp=sharp;
 const {POST}=await bundle('export {POST} from "./app/api/member/identity-photos/route"',{
   sharp:"export default globalThis.__photos.sharp",
   "@/lib/member-auth":"export const getMemberSession=async()=>({status:'active',memberId:'me',organizationId:'org'})",
   "@/lib/auth-actions":"export const allowAuthRequest=async()=>true",
   "@/lib/supabase/server":"export const createAdminClient=()=>({rpc:async(n,a)=>{globalThis.__photos.calls.push(a);return {data:'ok'}}})"
 });
 const image=async background=>new Blob([await sharp({create:{width:360,height:360,channels:3,background}}).withMetadata().jpeg().toBuffer()],{type:"image/jpeg"});
 const selfie=await image("blue"), doc=await image("green");
 const send=(file,consent="yes")=>{
   const form=new FormData();
   form.set("consent",consent);form.set("birth","1989-04-01");form.set("member","forged");
   form.set("selfie",selfie,"selfie.jpg");form.set("document",file,"id.jpg");
   return POST(new Request("https://example.test/api",{method:"POST",headers:{origin:"https://example.test"},body:form}));
 };
 assert.equal((await send(doc,"no")).status,400);
 assert.equal((await send(new Blob(["invalid"]))).status,400);
 assert.equal((await send(selfie)).status,400);
 assert.equal(s.calls.length,0);
 const success=await send(doc);assert.equal(success.status,200,await success.text());
 assert.equal(s.calls[0].p_member,"me");
 assert.equal(s.calls[0].p_org,"org");
 assert.equal((await sharp(Buffer.from(s.calls[0].p_document,"base64")).metadata()).exif,undefined);
});
