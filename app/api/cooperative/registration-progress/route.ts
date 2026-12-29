import { normalizeEmail } from "@/lib/auth-input";
import { registrationEmailVerified,verifiedDraftEmail } from "@/lib/cooperative-email-code";
import { restoreRegistrationSession } from "@/lib/cooperative-onboarding";
import { createAdminClient } from "@/lib/supabase/server";
import { hasSameRequestOrigin } from "@/lib/request-origin";
import { draftFields } from "@/lib/application-draft";
import { siteMode } from "@/lib/site-controls";
import { SUBSCRIPTION_PLANS } from "@/lib/utils/subscription";

const reply = (body:object,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"private,no-store"}});
export async function POST(request:Request){
  if (!hasSameRequestOrigin(request)||!request.headers.get("origin")||!request.headers.get("content-type")?.startsWith("application/json"))
    return reply({error:"Invalid request."},403);
  if (process.env.VERCEL_ENV==="preview") return reply({error:"Application tracking is available on the main website."},403);
  try {
    const input=await request.json().catch(()=>null);
    const email=input?.action==="track"&&!input.email?await verifiedDraftEmail():normalizeEmail(input?.email);
    if(!email||!await registrationEmailVerified(email)) return reply({error:"Verify the administrator email again."},403);
    const db=createAdminClient();
    const owner=await db.from("organization_admins").select("user_id,organization_id")
      .eq("email",email).eq("is_primary",true).eq("status","active").maybeSingle();
    if(owner.error) throw owner.error;
    if(input.action==="save"){
      if(owner.data) return reply({error:"An account already exists. Use Track application to continue."},409);
      const snapshot=draftFields(input.snapshot);
      if(!Number.isInteger(input.stage)||input.stage<1||input.stage>5||!Object.hasOwn(SUBSCRIPTION_PLANS,snapshot.selectedPlan))
        return reply({error:"Check your application details."},400);
      const now=Date.now();
      const saved=await db.from("cooperative_registration_drafts").upsert({
        email,stage:input.stage,snapshot,updated_at:new Date(now).toISOString(),
        expires_at:new Date(now+14*86400000).toISOString()
      },{onConflict:"email"});
      if(saved.error) throw saved.error;
      return reply({saved:true});
    }
    if(input.action!=="track") return reply({error:"Invalid action."},400);
    if(owner.data){
      const {organization_id,user_id}=owner.data;
      const invoice=await db.from("cooperative_subscription_invoices").select("id")
        .eq("organization_id",organization_id).eq("created_by",user_id).eq("purpose","registration")
        .eq("mode",process.env.PAYSTACK_SECRET_KEY?.startsWith("sk_test_")?"test":"live")
        .order("created_at",{ascending:false}).limit(1).maybeSingle();
      if(invoice.error) throw invoice.error;
      await restoreRegistrationSession({organizationId:organization_id,userId:user_id},invoice.data?.id);
      return reply({registered:true});
    }
    const result=await db.from("cooperative_registration_drafts").select("snapshot,stage,expires_at")
      .eq("email",email).gt("expires_at",new Date().toISOString()).maybeSingle();
    if(result.error) throw result.error;
    if(!result.data) return reply({error:"No saved application found for this email. Drafts expire after 14 days."},404);
    return reply({email,stage:result.data.stage,snapshot:draftFields(result.data.snapshot),expires:result.data.expires_at,open:(await siteMode())==="open"});
  } catch { return reply({error:"Application progress is unavailable. Please retry."},503); }
}
