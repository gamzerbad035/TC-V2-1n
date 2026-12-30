import { staffOwner } from "@/lib/staff-owner";
import { createAdminClient } from "@/lib/supabase/server";
import { recordAdminEvent } from "@/lib/console/server";
import { hasSameRequestOrigin } from "@/lib/request-origin";

export async function POST(req:Request) {
  const deny=()=>new Response(null,{status:403});
  if(process.env.VERCEL_ENV!=="production" || !req.headers.get("origin") || !hasSameRequestOrigin(req)) return deny();
  const owner=await staffOwner();
  if(!owner) return deny();
  const id=(await req.json().catch(()=>null))?.review;
  if(typeof id!=="string" || !/^[a-f\d-]{36}$/i.test(id))return deny();
  const db=createAdminClient();
  const review=await db.from("member_identity_reviews")
    .select("id,members!inner(user_id,email,date_of_birth,organization_id)")
    .eq("organization_id",owner.organizationId).eq("members.organization_id",owner.organizationId)
    .eq("method","documents").eq("state","pending").eq("id",id).maybeSingle();
  const member=review.data?.members as any;
  if(review.error || !member || member.user_id===owner.userId ||
    (owner.email && member.email?.toLowerCase()===owner.email.toLowerCase()))return deny();
  const {data,error}=await db.from("identity_evidence").select("birth_date,selfie,document")
    .eq("organization_id",owner.organizationId).eq("review_id",id).gt("purge_at",new Date().toISOString()).maybeSingle();
  if(error || !data) return deny();
  const logged=await recordAdminEvent(req,{kind:"cooperative",userId:owner.userId,organizationId:owner.organizationId,email:owner.email},
    "member.identity_evidence_viewed","success",{review:id});
  if(!logged)return deny();
  const mark=await db.from("identity_evidence").update({viewed_by:owner.userId})
    .eq("review_id",id).eq("organization_id",owner.organizationId).select("review_id").single();
  if(mark.error || !mark.data)return deny();
  return Response.json({...data,registered:member.date_of_birth},{headers:{"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer"}});
}
