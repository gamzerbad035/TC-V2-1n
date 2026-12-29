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
test("cooperative removal protects funds, rolls back blocked deletions and retains expired references", async t => {
  const db = new PGlite();
  t.after(()=>db.close());
  for(const file of ["schema.sql","triggers.sql"])
    await db.exec(readFileSync(root+"tests/fixtures/"+file,"utf8"));
  for(const file of readdirSync(root+"supabase/migrations").sort())
    await db.exec(readFileSync(root+"supabase/migrations/"+file,"utf8"));
  const q = async (sql,args=[]) => (await db.query(sql,args)).rows;
  const [org,other,actor,owner,id,member,branch] = Array.from({length:7},()=>crypto.randomUUID());
  await q("insert into auth.users(id,email) values($1,'owner@example.test'),($2,'actor@example.test')",[owner,actor]);
  await q("insert into super_admins(user_id,full_name,email,role,status) values($1,'Actor','actor@example.test','super_admin','active')",[actor]);
  for(const [key,label] of [[org,'one'],[other,'two']])
    await q("insert into organizations(id,name,email,cooperative_id,slug,status,subscription_plan,subscription_status,subscription_end_date)values($1,'Unity',$2,$3,$4,'active','trial','trial',now()+interval '2 days')",[key,label+'@example.test','COOP'+label,'unity-'+label]);
  await q("insert into organization_admins(organization_id,user_id,email,full_name,status) values($1,$2,'owner@example.test','Owner','active')",[org,owner]);
  await q("insert into cooperative_subscription_invoices(id,organization_id,created_by,reference,target_plan,old_plan,amount_kobo,duration_days,change_type,mode,status,expires_at,purpose) values($1,$2,$3,'ref','basic_annual','trial',19999000,365,'upgrade','live','pending',now()-interval '1 hour','registration')",[id,org,owner]);
  const remove=(refs=['ref'],user=actor)=>q("select remove_unpaid_cooperative($1,$2,'fixture',$3) as result",[org,user,refs]);
  await db.exec("set role authenticated");
  await assert.rejects(remove(),/permission denied/);
  await db.exec("reset role");
  await assert.rejects(remove(['ref'],owner),/administrative_confirmation_required/);
  await assert.rejects(remove([]),/checkout_protected/);
  await q("update cooperative_subscription_invoices set paid_at=now()");
  await assert.rejects(remove(),/checkout_protected/);
  await q("update cooperative_subscription_invoices set paid_at=null");
  await q("insert into members(id,organization_id,member_id,full_name,email,phone,status) values($1,$2,'MEMABC123','Jane Doe','j@example.test','08000000009','active')",[member,org]);
  await q("insert into member_wallets(member_id,organization_id,balance) values($1,$2,850.62)",[member,org]);
  await assert.rejects(remove(),/financial_history_protected/);
  await q("update member_wallets set balance=0");
  await q("insert into cooperative_branches(id,organization_id,name) values($1,$2,'Central')",[branch,org]);
  const assign=key=>q("insert into cooperative_branch_members(organization_id,member_id,branch_id) values($1,$2,$3)",[key,member,branch]);
  await assert.rejects(assign(other),/invalid_branch/);
  await assign(org);
  await assert.rejects(q("update cooperative_branches set active=false"),/branch_not_empty/);
  await db.exec("create table simulated_hold (organization_id uuid references organizations(id))");
  await q("insert into simulated_hold values ($1)",[org]);
  await assert.rejects(remove(),e=>e.code==="23503");
  const count=async table=>(await q("select count(*)::int n from "+table))[0].n;
  for(const table of ["organization_admins","cooperative_subscription_invoices","cooperative_branch_members","member_wallets"])
    assert.equal(await count(table),1);
  assert.equal(await count("retired_cooperative_checkouts"),0);
  assert.equal(await count("deleted_organizations_archive"),0);
  await db.exec("delete from simulated_hold; set role service_role");
  assert.deepEqual((await remove())[0].result.users,[owner]);
  await db.exec("reset role");
  assert.deepEqual(await q("select id from organizations"),[{id:other}]);
  assert.equal(await count("organization_admins"),0);
  assert.equal(await count("cooperative_subscription_invoices"),0);
  assert.equal(await count("deleted_organizations_archive"),1);
  assert.deepEqual(await q("select reference from retired_cooperative_checkouts"),[{reference:"ref"}]);
});

test("MFA, typed confirmation, expiry, provider status and commit precede external cleanup", async t=>{
  const s=globalThis.__removal={actor:null,invoice:{status:"pending",reference:"ref",expires_at:"2001-01-01"},status:"success",calls:[],blocked:true};
  t.after(()=>delete globalThis.__removal);
  const {POST}=await bundle('export {POST} from "./app/api/super_admin/organizations/delete/route"',{
    "next/server":"export const NextResponse=Response",
    "@/lib/console/server":"export const platformActor=async()=>globalThis.__removal.actor, recordAdminEvent=async()=>{}",
    "@/lib/cac-registration":"export const cacType=()=>({documents:[]})",
    "@/lib/cac-storage":"export const removeDocuments=async()=>globalThis.__removal.calls.push('files')",
    "@/lib/remove-orphaned-auth-user":"export const removeOrphanedAuthUser=async()=>globalThis.__removal.calls.push('auth')",
    "@/lib/subscription-billing":"export const platformBillingKey=()=> 'sk_live_fixture'",
    "@/lib/cooperative-wallet":"export const provider=async()=>({status:globalThis.__removal.status,domain:'live',reference:'ref',id:42})",
    "@/lib/supabase/server":`export function createAdminClient(){
      const s=globalThis.__removal;
      const q={select:()=>q,eq:()=>q,data:[s.invoice]};
      return {from:()=>q,rpc:async(n,a)=>{s.calls.push(a.p_confirmed);return s.blocked?{error:{code:"23503"}}:{data:{removed:true,users:["user"]}}}}
    }`
  });
  const request=async (reason="cleanup")=>(await POST(new Request("https://example.test",{method:"POST",
    body:JSON.stringify({organizationId:crypto.randomUUID(),deleteReason:reason,confirmationText:"DELETE PERMANENTLY"})}))).status;
  assert.equal(await request(),403);
  s.actor={userId:crypto.randomUUID()};
  assert.equal(await request(" "),400);
  assert.equal(await request(),409);
  s.status="pending";
  assert.equal(await request(),409);
  s.status="abandoned";s.invoice.expires_at="2099-01-01";
  assert.equal(await request(),409);
  assert.deepEqual(s.calls,[]);
  s.invoice.expires_at="2001-01-01";
  assert.equal(await request(),409);
  assert.deepEqual(s.calls,[["ref"]]);
  s.blocked=false;
  assert.equal(await request(),200);
  assert.deepEqual(s.calls,[["ref"],["ref"],"files","auth"]);
});

test("later verified receipts for retired checkouts go to review without activation",async t=>{
  const id=crypto.randomUUID(),reference="TCPLAN-"+id;
  const prior=process.env.PAYSTACK_SECRET_KEY;
  process.env.PAYSTACK_SECRET_KEY="sk_live_fixture";
  const s=globalThis.__late={receipt:null,
    invoice:{id,reference,mode:"live",organization_id:"org",amount_kobo:10000,target_plan:"basic_annual"},
    payment:{reference,id:45,status:"success",amount:10000,domain:"live",currency:"NGN",
      metadata:{payment_type:"cooperative_subscription",organization_id:"org",invoice_id:id,plan:"basic_annual"}}};
  t.after(()=>{delete globalThis.__late;if(prior===undefined)delete process.env.PAYSTACK_SECRET_KEY;else process.env.PAYSTACK_SECRET_KEY=prior});
  const {verifySubscriptionPayment}=await bundle('export {verifySubscriptionPayment} from "./lib/subscription-billing"',{
    "@/lib/cooperative-registration-notifications":"export async function sendConfirmedRegistration(){throw Error('unexpected registration')}",
    "@/lib/cooperative-wallet":"export const provider=async()=>globalThis.__late.payment",
    "@/lib/supabase/server":`export function createAdminClient(){return {from(table){
      const s=globalThis.__late;
      const q={select:()=>q,eq:()=>q,is:()=>q,update:data=>{s.receipt=data;return q},
        maybeSingle:async()=>({data:table==='retired_cooperative_checkouts'?s.invoice:null})};
      return q
    }}}`
  });
  await assert.rejects(verifySubscriptionPayment(reference,'org'),/not found/);
  s.payment.amount=999;
  await assert.rejects(verifySubscriptionPayment(reference),/does not match/);
  assert.equal(s.receipt,null);
  s.payment.amount=10000;
  assert.equal((await verifySubscriptionPayment(reference)).reviewRequired,true);
  assert.equal(s.receipt.provider_id,"45");
  assert.equal(s.receipt.review_required,true);
});
