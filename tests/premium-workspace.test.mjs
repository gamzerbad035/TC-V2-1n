import {test} from "node:test";
import assert from "node:assert/strict";
import {build} from "esbuild";
import {createHash} from "node:crypto";
async function bundle(contents,mocks={}){
  const r=await build({stdin:{contents,resolveDir:process.cwd(),loader:"ts"},platform:"node",bundle:true,format:"esm",write:false,
    plugins:[{name:"fixtures",setup(b){
      b.onResolve({filter:/.*/},a=>Object.hasOwn(mocks,a.path)?{path:a.path,namespace:"stub"}:undefined);
      b.onLoad({filter:/.*/,namespace:"stub"},a=>({contents:mocks[a.path]}));
    }}]});
  return import("data:text/javascript;base64,"+Buffer.from(r.outputFiles[0].text).toString("base64"));
}
const {hasPremium,schedule,activity,workbook}=await bundle('export * from "./lib/premium"; export * from "./lib/reporting/premium";export * from "./lib/reporting/workbook";');
const org={status:"active",subscription_plan:"premium_annual",subscription_status:"active",subscription_end_date:"2099-01-01"};
test("Premium features require a current subscription and respect scheduled changes",()=>{
  assert.equal(hasPremium(org),true);
  for(const change of [{status:"suspended"},{subscription_status:"trial"},{subscription_plan:"standard_annual"},{subscription_end_date:"invalid"},{scheduled_subscription_start:"2000-01-01"}])
    assert.equal(hasPremium({...org,...change}),false);
});
test("Premium trial balance preserves kobo, opening entries, Lagos cutoffs and mode",()=>{
  const post={created_at:"2025-01-01",financial_mode:"live",amount:100005,debit:"bank",credit:"income"};
  const rows=schedule([post,{...post,amount:1205,debit:"expense",credit:"bank",created_at:"2025-01-31T23:00:00Z"},{...post,financial_mode:"test"},{...post,created_at:"2025-03-02"}],{from:"2025-02-01",to:"2025-02-28"},"live");
  assert.deepEqual(rows[1],["External bank",1000.05,0,12.05,988]);
  assert.deepEqual(rows.at(-1),["Total",0,12.05,12.05,0]);
  assert.throws(()=>schedule([{...post,amount:0.1}],{from:"",to:""},"live"));
  assert.equal(new DataView(workbook(rows).buffer).getUint32(0,true),0x04034b50);
});
test("Current branch report excludes unassigned profiles and unrelated wallet movements",()=>{
  const members=["a","b"].map(id=>({id,member_id:id,status:"active",created_at:"2026-01-01"}));
  const entries=members.map((m,i)=>({scope:"member",code:m.id,date:"2026-01-01",type:"deposit",status:"completed",amount:i+1}));
  const rows=activity({members,entries,loans:[],balances:new Map(),mode:"live"},{from:"",to:""},["registrations","deposits"],new Map([["a","north"]]),"north");
  assert.deepEqual(rows.map(r=>r[1]),[1,1]);
});
test("Read-only integration checks the portal, token, expiry and revocation and returns aggregates only",async()=>{
  const key="cv_read_"+"a".repeat(64);
  const state=globalThis.__cvPremium={tenant:"a",valid:true,rows:[]};
  try{
    const {GET}=await bundle('export {GET} from "./app/api/v1/cooperative/summary/route"',{
      "@/lib/auth-actions":"export const allowAuthRequest=async()=>true",
      "@/lib/premium-server":"export const premiumTenant=async()=>globalThis.__cvPremium.tenant",
      "@/lib/supabase/server":`export function createAdminClient(){return {from(table){const s=globalThis.__cvPremium,where={};s.rows.push(where);
        const q={select(){return q},eq(k,v){where[k]=v;return q},in(){return q},gt(k,v){where[k]=v;return q},count:3,error:null,
        maybeSingle:async()=>({data:s.valid&&where.organization_id==="a"&&where.digest===s.digest&&where.expires_at?{}:null})};return q}}}`
    });
    state.digest=createHash("sha256").update(key).digest("hex");
    const call=k=>GET(new Request("https://test.invalid/api/v1/cooperative/summary",{headers:{Authorization:"Bearer "+k}}));
    assert.equal((await call("")).status,401);
    assert.equal((await call("cv_read_"+"b".repeat(64))).status,401);
    state.tenant="b";assert.equal((await call(key)).status,401);
    state.tenant="a";const response=await call(key);
    assert.equal(response.status,200);
    assert.deepEqual(Object.keys(await response.json()).sort(),["activeBranches","activeMembers","asOf","members"]);
    assert.ok(state.rows.slice(-3).every(r=>r.organization_id==="a"));
    state.valid=false;assert.equal((await call(key)).status,401);
  }finally{delete globalThis.__cvPremium}
});