import { createHash } from "node:crypto";
import { allowAuthRequest } from "@/lib/auth-actions";
import { premiumTenant } from "@/lib/premium-server";
import { createAdminClient } from "@/lib/supabase/server";
export async function GET(req:Request){
  const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"private,no-store","X-Content-Type-Options":"nosniff"}});
  const denied=()=>json({error:"Valid cooperative API key required."},401);
  try{
    const token=/^Bearer (cv_read_[0-9a-f]{64})$/.exec(req.headers.get("authorization")||"")?.[1];
    if(!token)return denied();
    const org=await premiumTenant(req);
    if(!org)return denied();
    const db=createAdminClient();
    const {data,error}=await db.from("cooperative_summary_keys").select("organization_id")
      .eq("organization_id",org).eq("digest",createHash("sha256").update(token).digest("hex")).gt("expires_at",new Date().toISOString()).maybeSingle();
    if(error)throw Error();
    if(!data)return denied();
    if(!await allowAuthRequest("summary-api:"+org,60))return json({error:"Rate limit reached."},429);
    const count=(table:string)=>db.from(table).select("id",{count:"exact",head:true}).eq("organization_id",org);
    const [all,active,branches]=await Promise.all([count("members"),count("members").in("status",["active","approved"]),count("cooperative_branches").eq("active",true)]);
    if([all,active,branches].some(r=>r.error||r.count===null))throw Error();
    return json({members:all.count,activeMembers:active.count,activeBranches:branches.count,asOf:new Date().toISOString()});
  }catch{return json({error:"Summary temporarily unavailable."},503)}
}