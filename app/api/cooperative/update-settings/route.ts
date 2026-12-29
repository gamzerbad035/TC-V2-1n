import { cooperativeActor, recordAdminEvent } from "@/lib/console/server";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { z } from "zod";

const contact = z.object({
  secondary_contact_person: z.string().trim().max(120).nullable().optional(),
  notification_email: z.union([z.string().trim().email().max(254),z.literal("")]).nullable().optional(),
  notification_phone: z.union([z.string().trim().max(30).regex(/^\+?[\d ()-]+$/)
    .refine(value=>/^\d{7,15}$/.test(value.replace(/\D/g,""))),z.literal("")]).nullable().optional(),
}).strict();
const fail=(error:string,status=403)=>NextResponse.json({error},{status});

export async function POST(req: Request) {
  try {
    const actor = await cooperativeActor();
    if (!actor?.isOwner) return fail("Only a cooperative owner can edit notification contacts.");
    const body = await req.json().catch(()=>null);
    if(!body || typeof body!=="object" || Array.isArray(body))return fail("Enter contact details.",400);
    const {organizationId,...fields}=body;
    if(organizationId!==undefined && organizationId!==actor.organizationId)
      return fail("Organization mismatch");
    if(Object.keys(fields).some(key=>!Object.hasOwn(contact.shape,key)))
      return fail("Only notification contacts can be changed here. Contact support for registered details or use the dedicated policy and billing pages.");
    const parsed=contact.safeParse(fields);
    if (!parsed.success || !Object.keys(fields).length)
      return fail("Check the contact name, email address and phone number.",400);
    const changes=Object.fromEntries(Object.entries(parsed.data).map(([key,value])=>[key,value || null]));
    const {data,error}=await createAdminClient().from("organizations")
      .update({...changes,updated_at:new Date().toISOString()})
      .eq("id",actor.organizationId).select("id").single();
    if(error||!data)return fail("Contact preferences could not be saved. Please retry.",503);
    await recordAdminEvent(req,actor,"cooperative.settings_updated","success",{fields:Object.keys(changes)});
    return NextResponse.json({success:true});
  } catch {
    return fail("Settings are unavailable. Please retry.",503);
  }
}
