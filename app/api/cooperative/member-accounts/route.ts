import { staffOwner } from "@/lib/staff-owner";
import { createAdminClient } from "@/lib/supabase/server";
import { recordAdminEvent } from "@/lib/console/server";
import { hasSameRequestOrigin } from "@/lib/request-origin";
import { paymentSettings } from "@/lib/cooperative-wallet";
const reply=(data:object,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
async function handle(req:Request){
 const owner=await staffOwner();
 if(!owner)return reply({error:"Only the cooperative owner can manage deposit accounts."},403);
 const org=owner.organizationId, db=createAdminClient();
 const {data:p,error}=await db.from("paystack_settings").select("member_accounts_enabled,is_enabled,public_key,updated_at,managed_by_platform").eq("organization_id",org).maybeSingle();
 if(error)return reply({error:"Could not check the current connection."},503);
 const available=process.env.VERCEL_ENV==="production" && !!p?.is_enabled && p.public_key?.startsWith("pk_live_");
 if(req.method==="GET")return reply({available,enabled:!!p?.member_accounts_enabled,managed:!!p?.managed_by_platform,revision:p?.updated_at});
 if(!req.headers.get("origin") || !hasSameRequestOrigin(req) || process.env.VERCEL_ENV!=="production")return reply({error:"Use your production portal."},403);
 const b=await req.json().catch(()=>null);
 if(!p || !p.updated_at || b?.revision!==p.updated_at || typeof b?.enabled!=="boolean" || (b.enabled && (!available || b.confirmed!==true)))
   return reply({error:"Refresh Payment settings and confirm the live connection."},409);
 if(b.enabled)try{await paymentSettings(org);}catch{return reply({error:"Complete cooperative and Paystack verification first."},403);}
 const result=await db.from("paystack_settings").update({member_accounts_enabled:b.enabled}).eq("organization_id",org).eq("updated_at",p.updated_at).select("updated_at").single();
 if(result.error || !result.data)return reply({error:"Connection changed. Refresh before retrying."},409);
 await recordAdminEvent(req,owner,"payments.member_accounts","success",{enabled:b.enabled});
 return reply({enabled:b.enabled,revision:result.data.updated_at});
}
export {handle as GET,handle as POST};
