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

test("public switches preserve previews and maintenance overrides launch",async()=>{
  const {publicMode}=await bundle('export {publicMode} from "./lib/site-controls"',{"@/lib/supabase/admin":"export function createAdminClient(){throw Error()}"});
  const flags={maintenance_enabled:false,countdown_enabled:true};
  assert.equal(publicMode(flags,"production",0),"countdown");
  assert.equal(publicMode({...flags,countdown_enabled:false},"production",0),"open");
  flags.maintenance_enabled=true;
  assert.equal(publicMode(flags,"production",0),"maintenance");
  assert.equal(publicMode(flags,"preview",0),"open");
});
test("saved applications exclude passwords, secrets, contact fields and documents",async()=>{
  const {draftFields}=await bundle('export {draftFields} from "./lib/application-draft"');
  assert.deepEqual(draftFields({orgName:" Example ",selectedPlan:"trial",password:"secret",documents:{},adminEmail:"me@example.com",cvn:"123",adminPhone:"123",state:{},pin:"123456",receivingAccountConsent:true}),{orgName:"Example",selectedPlan:"trial"});
});
test("administrative plan changes enforce platform MFA, strict fields and a successful write before notifying",async t=>{
  const s=globalThis.__adjustment={ok:false,conflict:true,sent:0};
  t.after(()=>delete globalThis.__adjustment);
  const {POST}=await bundle('export {POST} from "./app/api/super_admin/organizations/[id]/plan/route"',{
    "@/lib/console/server":"export const platformActor=async()=>globalThis.__adjustment.ok?{userId:'actor'}:null",
    "@/lib/request-origin":"export const hasSameRequestOrigin=()=>true",
    "@/lib/notification-email":"export async function sendTrackedNotification(input){globalThis.__adjustment.sent++;return input.email==='owner@example.test'}",
    "@/lib/supabase/server":`export function createAdminClient(){
      const q={select:()=>q,eq:()=>q,update:()=>q,maybeSingle:async()=>({data:{email:"owner@example.test",old_plan:"basic_monthly",new_plan:"standard_monthly"}})};
      return {from:()=>q,rpc:async()=>({error:globalThis.__adjustment.conflict?{code:"P0001",message:"open payment"}:null})};
    }`
  });
  const id=crypto.randomUUID(),body={id,code:"COOP12345678",old:"basic_monthly",target:"standard_monthly",reason:"Approved change",end:"2028-01-01T00:00:00Z"};
  const call=(data)=>POST(new Request("https://example.test/plan",{method:"POST",headers:{origin:"https://example.test","content-type":"application/json"},body:JSON.stringify(data)}),{params:Promise.resolve({id})});
  assert.equal((await call(body)).status,403);
  s.ok=true;
  assert.equal((await call({...body,actor:"fake"})).status,400);
  assert.equal((await call(body)).status,409);
  assert.equal(s.sent,0);
  s.conflict=false;
  assert.deepEqual(await (await call(body)).json(),{saved:true,sent:true});
  assert.equal(s.sent,1);
});
test("application tracking requires email proof, isolates drafts and reattaches only the owner's registration invoice",async t=>{
  const s=globalThis.__draftCase={verified:false,owner:null,session:null,saved:null,filters:{}};
  t.after(()=>delete globalThis.__draftCase);
  const {POST}=await bundle('export {POST} from "./app/api/cooperative/registration-progress/route"',{
    "@/lib/auth-input":"export const normalizeEmail=s=>s?.trim().toLowerCase()",
    "@/lib/request-origin":"export const hasSameRequestOrigin=()=>true",
    "@/lib/site-controls":'export const siteMode=async()=>"open"',
    "@/lib/cooperative-email-code":'export const verifiedDraftEmail=async()=>"owner@example.test", registrationEmailVerified=async email=>globalThis.__draftCase.verified && email==="owner@example.test"',
    "@/lib/cooperative-onboarding":"export const restoreRegistrationSession=async(actor,id)=>{globalThis.__draftCase.session={actor,id}}",
    "@/lib/supabase/server":`export function createAdminClient(){const state=globalThis.__draftCase;return {from(table){
      const q={select:()=>q,eq:(key,v)=>{state.filters[table+"."+key]=v;return q},gt:()=>q,order:()=>q,limit:()=>q,
        upsert:async data=>{state.saved=data;return {}},
        maybeSingle:async()=>({data:table==="organization_admins"?state.owner:table==="cooperative_registration_drafts"?state.saved:{id:"registration-invoice"}})};
      return q}}}`
  });
  const call=body=>POST(new Request("https://example.test/drafts",{method:"POST",headers:{origin:"https://example.test","content-type":"application/json"},body:JSON.stringify(body)}));
  const email="owner@example.test", application={email,action:"save",stage:3,snapshot:{selectedPlan:"trial",orgName:"Example",password:"private"}};
  assert.equal((await call(application)).status,403);
  s.verified=true;
  assert.equal((await call(application)).status,200);
  assert.equal(s.saved.snapshot.password,undefined);
  assert.equal((await call({action:"track",email:"other@example.test"})).status,403);
  assert.equal((await (await call({action:"track"})).json()).stage,3);
  assert.equal(s.filters["cooperative_registration_drafts.email"],email);
  s.owner={user_id:"owner",organization_id:"tenant"};
  assert.equal((await call(application)).status,409);
  assert.deepEqual(await (await call({action:"track",email})).json(),{registered:true});
  assert.deepEqual(s.session,{actor:{organizationId:"tenant",userId:"owner"},id:"registration-invoice"});
  assert.equal(s.filters["cooperative_subscription_invoices.created_by"],"owner");
  assert.equal(s.filters["cooperative_subscription_invoices.organization_id"],"tenant");
  assert.equal(s.filters["cooperative_subscription_invoices.purpose"],"registration");
});
