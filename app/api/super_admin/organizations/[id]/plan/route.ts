import { z } from "zod";
import { platformActor } from "@/lib/console/server";
import { createAdminClient } from "@/lib/supabase/server";
import { hasSameRequestOrigin } from "@/lib/request-origin";
import { sendTrackedNotification } from "@/lib/notification-email";
import { planName,lagosDate } from "@/lib/platform-billing";

const plan=z.string().regex(/^(basic|standard|premium)_(annual|monthly)$/);
const change=z.object({
  id:z.string().uuid(),code:z.string().trim().min(1),old:z.string().pipe(plan),
  end:z.string().datetime({offset:true}),target:plan,reason:z.string().trim().min(8).max(500)
}).strict();
const retry=z.object({retry:z.string().uuid()}).strict();
const fail=(error:string,status=400)=>Response.json({error},{status});
export async function POST(request:Request,{params}:{params:Promise<{id:string}>}){
  if(!hasSameRequestOrigin(request)||!request.headers.get("origin")||!request.headers.get("content-type")?.startsWith("application/json"))
    return fail("Invalid request.",403);
  const actor=await platformActor();
  if(!actor) return fail("Administrator access required.",403);
  const {id}=await params;
  const payload=z.union([change,retry]).safeParse(await request.json().catch(()=>null));
  if(!payload.success||!z.string().uuid().safeParse(id).success) return fail("Check your plan, reason and confirmation.");
  const input=payload.data;
  const db=createAdminClient();
  const owner=await db.from("organization_admins").select("email").eq("organization_id",id).eq("is_primary",true).eq("status","active").maybeSingle();
  if(owner.error||!owner.data?.email)return fail("Confirm the active primary administrator before continuing.",409);
  const token="retry" in input?input.retry:input.id;
  if(!("retry" in input)){
    const {error}=await db.rpc("adjust_cooperative_plan",{
      p_id:input.id,p_org:id,p_actor:actor.userId,p_code:input.code,p_old:input.old,
      p_end:input.end,p_new:input.target,p_reason:input.reason,
    });
    if(error) return fail(error.code==="P0001"?error.message:"Unable to change this plan. Refresh the account and check its term.",409);
  }
  const record=await db.from("cooperative_plan_adjustments")
    .select("old_plan,new_plan,ends_at,notified_at,created_at").eq("id",token).eq("organization_id",id).maybeSingle();
  if(record.error||!record.data)return fail("Reload the account to confirm the saved change before retrying.",409);
  const row=record.data;
  if(row.notified_at)return Response.json({saved:true,sent:true});
  const key="plan-adjustment:"+token;
  // Only a confirmed failed delivery can be claimed again. Never repeat a pending send.
  if("retry" in input){
    await db.from("notification_email_deliveries").delete().eq("event_key",key)
      .eq("organization_id",id).eq("status","failed");
  }
  const sent=await sendTrackedNotification({key,event:"activity.plan_adjusted",org:id,
    email:owner.data.email,title:"Your CoovantaOS subscription has changed",
    paragraphs:[
      "On "+lagosDate(row.created_at)+", your cooperative’s plan changed from "+planName(row.old_plan)+" to "+planName(row.new_plan)+".",
      "The term still ends on "+lagosDate(row.ends_at)+". This adjustment did not charge your account or issue a refund.",
      "Review features in Settings → Subscription. Contact account support if you did not expect this change."
    ]});
  if(sent)await db.from("cooperative_plan_adjustments").update({notified_at:new Date().toISOString()}).eq("id",token);
  return Response.json({saved:true,sent});
}
