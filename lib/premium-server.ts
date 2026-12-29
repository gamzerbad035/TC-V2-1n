import { createAdminClient } from "@/lib/supabase/server";
import { readRows } from "@/lib/reporting/load";
import { requestTenant } from "@/lib/tenant-host";
import { hasPremium, type Workspace, type Branch, type Listing } from "./premium";

export async function premiumTenant(req: Request) {
  const tenant=await requestTenant(req);
  if (!tenant) return null;
  const {data,error}=await createAdminClient().from("organizations")
    .select("id,status,subscription_plan,subscription_status,subscription_end_date,scheduled_subscription_start")
    .eq("id",tenant.id).maybeSingle();
  if(error) throw Error("Plan unavailable");
  return hasPremium(data) ? tenant.id : null;
}
export async function branchData(org:string) {
  const db=createAdminClient();
  const [branches,roster]=await Promise.all([
    readRows<Branch>(db,org,"cooperative_branches","id,name,active"),
    readRows<{branch_id:string; member_id:string}>(db,org,"cooperative_branch_members","member_id,branch_id","member_id")
  ]);
  return {branches:branches.sort((a,b)=>a.name.localeCompare(b.name)), assignments:new Map(roster.map(r=>[r.member_id,r.branch_id]))};
}
export async function workspace(org:string):Promise<Workspace>{
  const db=createAdminClient();
  const [{branches,assignments},people,brand,key]=await Promise.all([
    branchData(org),
    readRows<Omit<Listing,"branch">>(db,org,"members","id,member_id,full_name"),
    db.from("cooperative_branding").select("accent,logo").eq("organization_id",org).maybeSingle(),
    db.from("cooperative_summary_keys").select("suffix,expires_at").eq("organization_id",org).maybeSingle()
  ]);
  if(brand.error||key.error)throw Error("Workspace unavailable");
  return {branches,people:people.map(p=>({...p,branch:assignments.get(p.id)??""})).sort((a,b)=>a.member_id.localeCompare(b.member_id)),brand:brand.data,key:key.data};
}
