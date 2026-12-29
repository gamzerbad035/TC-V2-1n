import { premiumTenant } from "@/lib/premium-server";
import { createAdminClient } from "@/lib/supabase/server";
export async function GET(req:Request){
  const json=(data:unknown)=>Response.json({brand:data},{headers:{"Cache-Control":"private,no-store"}});
  try{
    const org=await premiumTenant(req);
    if(!org)return json(null);
    const {data,error}=await createAdminClient().from("cooperative_branding").select("logo,accent").eq("organization_id",org).maybeSingle();
    return json(error?null:data);
  }catch{return json(null)}
}