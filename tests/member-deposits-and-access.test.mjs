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
  const {GET,POST}=await bundle('export {GET,POST} from "./app/api/member/virtual-account/route"',{
    "@/lib/member-auth":"export const getMemberSession=async()=>({organizationId:'org',memberId:'member',status:'active'})",
    "@/lib/auth-actions":"export const allowAuthRequest=async()=>true",
    "@/lib/cooperative-receiving-account":"export const keyFingerprint=()=> 'fingerprint'",
    "@/lib/cooperative-wallet":`export const paymentSettings=async()=>({secret_key:'sk_live_fixture'}),findPaystackCustomer=async()=>null;
      export async function provider(path,key,body){
        if(path.endsWith("/identification")){globalThis.__number.identification=body;return}
        if(path==='customer'||path==='customer/CUS_one')return {id:1,customer_code:'CUS_one',email:'fixture@example.invalid',metadata:globalThis.__number.metadata};
        if(path.includes('?'))return [];
        return {id:2,active:true,assigned:true,currency:'NGN',account_number:'0123456789',account_name:'Test',bank:{name:'Fixture'},customer:{customer_code:globalThis.__number.code}}
      }`,
    "@/lib/supabase/server":`export function createAdminClient(){const s=globalThis.__number;return {
      rpc:async(name,args)=>{if(name==="member_identity_current")return {data:true};
        if(name==="member_bank_validation"){s.validationArgs=args;return {data:{bank_code:"044",account_number:"1111111111",bvn:"33333333333"}}}
        s.calls++;s.args=args;return {data:{id:"reservation",code:s.validation?"CUS_one":null,needs_validation:s.validation,email:"fixture@example.invalid",first_name:"Test",last_name:"Member"}}},
      from(table){const q={select:()=>q,eq:()=>q,update(p){s.patches.push(p);return q},single:async()=>({data:{id:"reservation"}}),maybeSingle:async()=>({data:table==="paystack_settings"?{member_accounts_enabled:s.enabled}:s.row||null})};return q}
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
  state.metadata=JSON.stringify({trustcoop_cooperative_id:"other"});
  const mismatch=await POST(post({consent:true}));
  assert.equal((await mismatch.json()).code,"personal_account_ownership");
  assert.equal(state.patches.some(p=>p.account_number),false);
  state.row=state.patches.at(-1);
  assert.equal(state.row.request_stage,"ownership");
  assert.ok(Number.isFinite(Date.parse(state.row.result_at)));
  const refresh=async()=> (await GET(new Request("https://example.test/api"))).json();
  const followup=await refresh();
  assert.equal(followup.request.state,"Needs review");
  assert.match(followup.request.message,/customer belongs/);
  assert.equal(followup.request.at,state.row.result_at);
  assert.equal(followup.account,undefined);
  assert.equal(followup.canChangeEmail,true);
  state.row={request_stage:"ownership",customer_code:"CUS_one"};
  assert.equal((await refresh()).canChangeEmail,false);
  state.row={deposit_email:"other@example.invalid",request_stage:null};
  assert.equal((await refresh()).request,null);
  assert.equal((await refresh()).depositEmail,"other@example.invalid");
  state.row={lease_until:"2099-01-01T00:00:00Z"};
  assert.equal((await refresh()).request.state,"Processing");
  state.row={consent_at:"2026-12-31"};
  assert.equal((await refresh()).request.state,"Needs review");
  state.metadata=JSON.stringify({trustcoop_cooperative_id:"org",trustcoop_member_id:"member"});
  const res=await POST(post({consent:true,memberId:"forged",org:"wrong"}));
  assert.equal((await res.json()).account.account_number,"0123456789");
  assert.equal(state.args.p_member,"member");
  assert.equal(state.args.p_org,"org");
  state.validation=true;
  state.row={request_stage:"validation",customer_code:"CUS_one"};
  assert.equal((await refresh()).validation,"required");
  assert.equal(state.identification,undefined);
  const checked=await POST(post({consent:true,validationConsent:true,bvn:"99999999999"}))
  assert.equal(checked.status,202)
  assert.equal(state.identification.bvn,"33333333333")
  assert.equal(state.validationArgs.p_member,"member")
  assert.doesNotMatch(await checked.text(),/33333333333|1111111111/)
  state.row.validation_consent_at=new Date().toISOString()
  assert.equal((await refresh()).validation,"submitted");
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
   "@/lib/cooperative-wallet":`export const paymentSettings=async()=>{throw Error("unexpected legacy routing")}; export async function provider(path){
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

test("member pages keep navigation while loading and never publish the cooperative account",async()=>{
  const {GET}=await bundle('export {GET} from "./app/api/member/cooperative-account/route"');
  const response=await GET();
  assert.match(response.headers.get("cache-control"),/no-store/);
  assert.deepEqual(await response.json(),{account:null});
  for(const name of ["applications","wallet","dashboard","loans","profile","savings","services","services/[serviceId]/apply"]){
    const page=readFileSync(root+"app/member/"+name+"/page.tsx","utf8");
    assert.match(page,/<MemberPageLoading /);
    assert.doesNotMatch(page,/CooperativeBankTransfer|<Skeleton|api\/member\/cooperative-account/);
  }
  assert.match(readFileSync(root+"app/member/dashboard/page.tsx","utf8"),/<Identity summary/);
});

test("approved, pending and expired identities remain separate from payment or provider availability",async()=>{
  const {memberIdentityState}=await bundle('export {memberIdentityState} from "./lib/member-identity-state"');
  let current=true, row={state:"verified",expires_at:"2099-01-01",method:"documents"};
  const db={
    rpc:async(name,args)=>{
      assert.equal(name,"member_identity_current");
      assert.deepEqual(args,{p_org:"ours",p_member:"mine"});
      return {data:current};
    },
    from(table){
      assert.equal(table,"member_identity_reviews");
      const filters={};
      const q={select:()=>q,eq:(k,v)=>{filters[k]=v;return q},gt:()=>q,limit:()=>q,order:()=>q,
        maybeSingle:async()=>{
          assert.equal(filters.organization_id,"ours");assert.equal(filters.member_id,"mine");
          if(current)assert.equal(filters.state,"verified");
          return {data:row};
        }};
      return q;
    }
  };
  const status=()=>memberIdentityState(db,"ours","mine");
  assert.equal((await status()).state,"verified");
  current=false;row.expires_at="2020-01-01";
  assert.equal((await status()).state,"expired");
  row={state:"pending",method:"documents",requested_at:new Date().toISOString()};
  assert.equal((await status()).state,"pending"); assert.equal((await status()).needsPhotos,false);
  row.requested_at="2020-01-01";assert.equal((await status()).needsPhotos,true);
  current=null;await assert.rejects(status);
});

test("profile writes fill only missing values and reject concurrent or alternate overwrite attempts",async t=>{
  const st=globalThis.__lockedProfile={member:{id:"me",organization_id:"ours",first_name:"Ann",monthly_income:0,phone:"08000000001",address:null},writes:0};
  t.after(()=>delete globalThis.__lockedProfile);
  const api=await bundle(`export {PUT} from "./app/api/member/profile/route";
    export {POST as first} from "./app/api/member/complete-profile/route";
    export {POST as second} from "./app/api/member/auth/complete-profile/route";`,{
    "next/server":"export const NextResponse=Response",
    "@/lib/member-auth":"export const getMemberSession=async()=>({memberId:'me',organizationId:'ours'})",
    "@/lib/staff-permissions":"export const staffSubscriptionActive=()=>true",
    "@/lib/member-action-password":"export const confirmMemberActionPassword=async()=>Response.json({},{status:403})",
    "@/lib/supabase/server":`export function createAdminClient(){const s=globalThis.__lockedProfile;
      return {from(){let patch;const where={};const q={select:()=>q,eq:(k,v)=>{where[k]=v;return q},is:(k,v)=>q.eq(k,v),
        single:async()=>({data:{...s.member}}),update:p=>{patch=p;return q},maybeSingle:async()=>{
          if(s.race)s.member.address="Other tab";
          if(where.id!=="me" || where.organization_id!=="ours" || Object.entries(where).some(([k,v])=>s.member[k]!==v))return {data:null};
          s.writes++; Object.assign(s.member,patch);return {data:s.member};
        }};return q}}}`
  });
  for(const fn of Object.values(api)){
    for(const change of [{first_name:"Ben"},{phone:null},{monthly_income:10},{email:"x"},{status:"active"}])
      assert.equal((await fn(post(change))).status,409);
  }
  assert.equal((await api.PUT(post({date_of_birth:"1990-02-30"}))).status,400);
  assert.equal(st.writes,0);
  assert.equal((await api.PUT(post({bank_code:"058",bank_account_number:"0123456789",bank_account_name:"Ann"}))).status,403);
  st.race=true;
  assert.equal((await api.PUT(post({address:"Overwrite"}))).status,409);
  assert.equal(st.member.address,"Other tab");
  st.member.address=null;st.race=false;
  assert.equal((await api.PUT(post({address:"  Kaduna  "}))).status,200);
  assert.equal(st.member.address,"Kaduna");
  assert.equal((await api.PUT(post({address:"Replace"}))).status,409);
  assert.equal(st.writes,1);
});

test("Bank transfer check reconciles only a verified dedicated transfer for the signed-in membership",async t=>{
 const old=process.env.VERCEL_ENV
 t.after(()=>{delete globalThis.__checkDva;if(old===undefined)delete process.env.VERCEL_ENV;else process.env.VERCEL_ENV=old})
 const now=Date.now()
 const account={account_number:"0123456789",customer_code:"CUS_one",provider_account_id:"2345",result_at:new Date(now-70000).toISOString(),id:"link"}
 const customer={customer_code:"CUS_one",id:123}
 const trx={channel:"dedicated_nuban",currency:"NGN",status:"success",domain:"live",amount:20000,fees:200,id:6789,reference:"mock-ref",paid_at:new Date(now-10000).toISOString(),created_at:new Date(now-11000).toISOString(),customer,authorization:{receiver_bank_account_number:account.account_number}}
 const s=globalThis.__checkDva={active:true,allowed:true,account,dva:{id:2345,customer,active:true,assigned:true,currency:"NGN",account_number:account.account_number,bank:{slug:"test-bank"}},list:[],verified:trx,posted:[],calls:[],writes:[]}
 const {POST}=await bundle('export {POST} from "./app/api/member/wallet/check-bank-transfer/route"',{
  "next/server":"export const NextResponse=Response",
  "@/lib/member-auth":'export const getMemberSession=async()=>globalThis.__checkDva.active?{organizationId:"org",memberId:"member",status:"active"}:null',
  "@/lib/activity-sms":"export const sendActivitySMS=async()=>{throw Error()}",
  "@/lib/paystack-checkout-settlement":"export const settleVerifiedCheckout=()=>{throw Error()}",
  "@/lib/auth-actions":"export const allowAuthRequest=async()=>globalThis.__checkDva.allowed",
  "@/lib/cooperative-receiving-account":"export const keyFingerprint=()=> 'merchant'",
  "@/lib/cooperative-wallet":`export const paymentSettings=async()=>({secret_key:globalThis.__checkDva.test?"sk_test_fixture":"sk_live_fixture"})
    export async function provider(path){
     const s=globalThis.__checkDva;s.calls.push(path);
     if(path==="dedicated_account/2345")return s.dva;
     if(path.startsWith("transaction?customer=123&"))return s.list;
     if(path==="transaction/verify/mock-ref")return s.verified;
     if(path.startsWith("dedicated_account/requery?"))return null;
     throw Error("unexpected request")
    }`,
  "@/lib/supabase/server":`export function createAdminClient(){const s=globalThis.__checkDva;return {
    from(name){const f={};const q={select:()=>q,eq(k,v){f[k]=v;return q},is:()=>q,gte:async()=>({data:s.posted}),maybeSingle:async()=>{
      if(f.member_id!=="member"||f.organization_id!=="org")return {error:true};
      if(name==="member_deposit_accounts"&&f.key_fingerprint==="merchant")return {data:s.account}
      if(name==="paystack_bank_receipts")return {data:s.posted.find(p=>p.provider_id===f.provider_id&&p.reference===f.reference&&p.id===f.id)}
      return {error:true}
    }};return q},
    rpc:async(n,a)=>{if(n!=="record_paystack_receipt")throw Error();s.writes.push(a);s.posted.push({id:"receipt",provider_id:a.p_provider,reference:a.p_reference});return {data:"receipt"}}
  }}`
 })
 const run=()=>POST(post({memberId:"someone",account_number:"9999999999",amount:200000,reference:"forged"}))
 process.env.VERCEL_ENV="preview"
 assert.equal((await run()).status,403)
 process.env.VERCEL_ENV="production"
 s.active=false;assert.equal((await run()).status,403);s.active=true
 s.test=true;assert.equal((await run()).status,409);s.test=false
 s.allowed=false;assert.equal((await run()).status,429);s.allowed=true
 assert.equal(s.calls.length,0)
 s.dva.assigned=false;assert.equal((await run()).status,409);s.dva.assigned=true
 assert.match((await (await run()).json()).message,/No new confirmed/)
 assert.match(s.calls.at(-1),/^dedicated_account\/requery\?account_number=0123456789&provider_slug=test-bank&date=/)
 s.list=[trx]
 for(const patch of [{id:7890},{status:"failed"},{channel:"card"},{fees:null},{domain:"test"},{currency:"USD"},{amount:20100},{customer:{...customer,customer_code:"CUS_another"}},{authorization:{receiver_bank_account_number:"9999999999"}},{reference:"invalid"},{paid_at:new Date(now-80000).toISOString()}]){
  s.verified={...trx,...patch}
  assert.equal((await run()).status,409)
 }
 assert.equal(s.writes.length,0)
 s.verified=trx
 assert.match((await (await run()).json()).message,/198.00/)
 assert.deepEqual(s.writes,[{p_org:"org",p_member:"member",p_account:null,p_reference:"mock-ref",p_provider:"6789",p_amount:200,p_fee:2,p_mode:"live"}])
 await run();assert.equal(s.writes.length,1)
})

test("old platform URL recovers only a signed, verified transfer to a unique live member account", async (t) => {
  const { createHmac, createHash } = await import("node:crypto");
  const before = process.env.VERCEL_ENV;
  t.after(() => {
    if (before === undefined) delete process.env.VERCEL_ENV;
    else process.env.VERCEL_ENV = before;
    delete globalThis.__oldPaystack;
  });
  process.env.VERCEL_ENV = "production";
  const key = "sk_live_fixture_only",
    receiver = "0123456789",
    customer = { customer_code: "CUS_example", id: 2 };
  const link = {
    id: "link",
    organization_id: "coop",
    member_id: "owner",
    provider_account_id: "42",
    account_number: receiver,
    customer_code: customer.customer_code,
    result_at: "2025-01-01T00:00:00Z",
    key_fingerprint: createHash("sha256").update(key).digest("hex"),
  };
  const data = {
    id: 1234,
    reference: "test-payment",
    status: "success",
    domain: "live",
    currency: "NGN",
    amount: 20000,
    fees: 200,
    customer,
    channel: "dedicated_nuban",
    authorization: { receiver_bank_account_number: receiver },
    paid_at: "2025-01-01T00:01:00Z",
    metadata: { member_id: "forged", organization_id: "fake" },
  };
  const s = (globalThis.__oldPaystack = {
    key,
    link,
    verified: data,
    settings: { secret_key: key, managed_by_platform: false },
    account: {
      id: 42,
      account_number: receiver,
      currency: "NGN",
      customer,
      active: true,
      assigned: true,
    },
    calls: [],
    writes: [],
    platform: null,
  });
  const { POST } = await bundle(
    'export {POST} from "./app/api/webhooks/paystack/route"',
    {
      "next/server": "export const NextResponse=Response",
      "@/lib/subscription-webhook":
        "export const subscriptionWebhook=()=>{throw Error()}",
      "@/lib/activity-sms": "export const sendActivitySMS=async()=>{}",
      "@/lib/paystack-checkout-settlement":
        "export const settleVerifiedCheckout=()=>{throw Error()}",
      "@/lib/cooperative-receiving-account": `import {createHash} from "node:crypto";export const keyFingerprint=k=>createHash("sha256").update(k).digest("hex")`,
      "@/lib/cooperative-wallet": `
      const s=globalThis.__oldPaystack;
      export async function paymentSettings(org){if(org!=="coop")throw Error();return s.settings}
      export async function provider(path,key){
        s.calls.push(path)
        if(key!==s.key)throw Error()
        if(path==="transaction/verify/test-payment")return s.verified
        if(path==="dedicated_account/42")return s.account
        throw Error()
      }`,
      "@/lib/supabase/server": `export function createAdminClient(){
      const s=globalThis.__oldPaystack
      return {rpc:async(n,a)=>{if(n!=="record_paystack_receipt")throw Error();s.writes.push(a);return {data:"receipt"}},
      from(table){
        const f={},q={select:()=>q,eq(k,v){f[k]=v;return q},is(k,v){f[k]=v;return q},async maybeSingle(){
          if(table==="paystack_settings"&&f.organization_id===null)return {data:s.platform}
          if(table==="member_deposit_accounts"){
            if(s.ambiguous)return {error:true}
            if(!f.customer_code||!f.account_number||Object.keys(f).some(k=>s.link[k]!==f[k]))return {data:null}
            if(f.organization_id&&s.changed)return {data:{...s.link,member_id:"other"}}
            return {data:s.link}
          }
          if(f.organization_id!=="coop")throw Error()
          if(table==="cooperative_receiving_accounts")return {data:s.collision?{id:"shared"}:null}
          if(table==="members"&&f.id==="owner")return {data:{id:"owner",organization_id:"coop",status:"active"}}
          throw Error()
        }};return q
      }}
    }`,
    },
  );
  const send = (patch = {}, secret = key) => {
    const body = JSON.stringify({
      event: "charge.success",
      data: { ...data, ...patch },
    });
    return POST(
      new Request("https://coovantaos.com.ng/api/webhooks/paystack", {
        method: "POST",
        body,
        headers: {
          "x-paystack-signature": createHmac("sha512", secret)
            .update(body)
            .digest("hex"),
        },
      }),
    );
  };
  assert.equal((await send({}, "wrong")).status, 503);
  s.platform = { secret_key: "sk_live_some-other-key" };
  assert.equal((await send()).status, 401);
  s.platform = null;
  s.ambiguous = true;
  assert.equal((await send()).status, 503);
  s.ambiguous = false;
  s.settings.managed_by_platform = true;
  assert.equal((await send()).status, 503);
  s.settings.managed_by_platform = false;
  for (const patch of [
    { domain: "test" },
    { channel: "card" },
    { customer: { customer_code: "CUS_other" } },
    { authorization: { receiver_bank_account_number: "1111111111" } },
  ])
    assert.equal((await send(patch)).status, 503);
  assert.deepEqual(s.calls, []);
  for (const patch of [
    { paid_at: "2024-12-31T23:59:59Z" },
    { amount: 20001 },
    { id: 11 },
    { customer: { customer_code: "CUS_other" } },
    { channel: "card" },
    { authorization: { receiver_bank_account_number: "1111111111" } },
  ]) {
    s.verified = { ...data, ...patch };
    assert.equal((await send()).status, 503);
  }
  s.verified = data;
  s.changed = true;
  assert.equal((await send()).status, 503);
  s.changed = false;
  s.collision = true;
  assert.equal((await send()).status, 503);
  s.collision = false;
  s.account.assigned = false;
  assert.equal((await send()).status, 503);
  s.account.assigned = true;
  assert.equal(s.writes.length, 0);
  assert.equal((await send()).status, 200);
  assert.deepEqual(s.writes, [
    {
      p_org: "coop",
      p_account: null,
      p_member: "owner",
      p_provider: "1234",
      p_reference: "test-payment",
      p_mode: "live",
      p_amount: 200,
      p_fee: 2,
    },
  ]);
});
