import {randomUUID} from "node:crypto";
import { getMemberSession } from "@/lib/member-auth";
import { hasSameRequestOrigin } from "@/lib/request-origin";
import { createAdminClient } from "@/lib/supabase/server";
import { allowAuthRequest } from "@/lib/auth-actions";
import { keyFingerprint } from "@/lib/cooperative-receiving-account";
import { paymentSettings, provider, findPaystackCustomer } from "@/lib/cooperative-wallet";
const reply=(body:object,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
const reject=(error:string,status=409)=>reply({error},status);
async function handle(req:Request){
 const member=await getMemberSession();
 if(!member || member.requirePasswordChange || member.status!=="active")return reject("Active member required.",403);
 const org=member.organizationId, id=member.memberId, db=createAdminClient();
 const settings=await db.from("paystack_settings").select("member_accounts_enabled").eq("organization_id",org).maybeSingle();
 if(settings.error)return reject("Could not check your payment method.",503);
 const available=!!settings.data?.member_accounts_enabled;
 let key="";
 try {key=(await paymentSettings(org)).secret_key;} catch {}
 if(process.env.VERCEL_ENV!=="production" || !key.startsWith("sk_live_"))
   return req.method==="GET" ? reply({available:false}) : reject("Personal numbers require live Paystack.");
 const hash=keyFingerprint(key);
 const row=await db.from("member_deposit_accounts").select("account_name,account_number,bank_name")
   .eq("organization_id",org).eq("member_id",id).eq("key_fingerprint",hash).maybeSingle();
 if(row.error)return reject("Account details unavailable. Refresh your wallet.",503);
 if(row.data?.account_number)return reply({account:row.data});
 if(req.method==="GET"){
   if(!available)return reply({available:false});
   const identity=await db.rpc("member_identity_current",{p_org:org,p_member:id});
   return reply({available,verified:identity.data===true});
 }
 if(!req.headers.get("origin") || !hasSameRequestOrigin(req) || !available || (await req.json().catch(()=>null))?.consent!==true)
   return reject("Confirm your consent on the wallet page.",403);
 if(!await allowAuthRequest("member-account:"+org+":"+id,3))return reject("Please wait before trying again.",429);
 const lease=randomUUID();
 const {data:a,error}=await db.rpc("reserve_member_deposit",{p_org:org,p_member:id,p_key:hash,p_lease:lease});
 if(error||!a)return reject(error?.code==="P0001"?error.message:"Refresh and check membership details.");
 const save=async(patch:Record<string,unknown>)=>{
   const r=await db.from("member_deposit_accounts").update(patch).eq("id",a.id).eq("organization_id",org).eq("member_id",id).eq("lease",lease).select("id").single();
   if(r.error || !r.data)throw Error("Reservation changed");
 };
 try {
   const details={first_name:a.first_name,last_name:a.last_name,phone:a.phone};
   const customer=a.code?await provider("customer/"+encodeURIComponent(a.code),key):
     (await findPaystackCustomer(a.email,key)) || await provider("customer",key,{
       ...details,email:a.email,metadata:{trustcoop_member_id:id,trustcoop_cooperative_id:org,trustcoop_account_purpose:"member_deposit"}});
   const code=customer?.customer_code, meta=customer?.metadata || {};
   const same=(v:string,w:string)=>!v || v.trim().toLowerCase()===w.trim().toLowerCase();
   if(!customer?.id || !code || customer.email?.toLowerCase()!==a.email || (a.code&&code!==a.code) ||
     (customer.domain && customer.domain!=="live") || typeof meta!=="object" ||
     !same(customer.first_name,a.first_name)||!same(customer.last_name,a.last_name)||
     (customer.phone && customer.phone.replace(/\D/g,"").slice(-10)!==a.phone.replace(/\D/g,"").slice(-10)) ||
     [meta.member_id,meta.trustcoop_member_id].some(v=>v&&v!==id) ||
     [meta.organization_id,meta.trustcoop_cooperative_id].some(v=>v&&v!==org) ||
     (meta.trustcoop_account_purpose&&meta.trustcoop_account_purpose!=="member_deposit"))
      throw Error("Customer ownership");
   const accounts=await provider("dedicated_account?customer="+encodeURIComponent(customer.id),key);
   // Never adopt a previously issued account on the strength of an email address.
   if(!Array.isArray(accounts) || accounts.length>1 || (accounts.length&&!a.code)) throw Error("Ownership review");
   if(!a.code)await save({customer_code:code});
   const d=accounts[0] || await provider("dedicated_account",key,{customer:code,...details});
   if(!d?.id || !d.active || !d.assigned || d.customer?.customer_code!==code || d.currency!=="NGN" ||
     !/^\d{10}$/.test(d.account_number) || !d.account_name || !d.bank?.name)throw Error("Unverified assignment");
   const account={account_name:d.account_name,account_number:d.account_number,bank_name:d.bank.name};
   await save({...account,provider_account_id:String(d.id),lease:null,lease_until:null});
   return reply({account});
 } catch {
   await save({lease:null,lease_until:null}).catch(()=>{});
   return reject("No account number confirmed. Ask your cooperative to check Paystack customer validation and account eligibility. You can still use Fund Wallet.");
 }
}
export {handle as GET,handle as POST};
