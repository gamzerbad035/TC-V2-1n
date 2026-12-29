import { randomBytes,createHash } from "node:crypto";
import sharp from "sharp";
import {z} from "zod";
import {staffOwner} from "@/lib/staff-owner";
import {hasPremium} from "@/lib/premium";
import {workspace} from "@/lib/premium-server";
import {createAdminClient} from "@/lib/supabase/server";
import {recordAdminEvent} from "@/lib/console/server";
import {allowAuthRequest} from "@/lib/auth-actions";

const uuid=z.string().uuid();
const name=z.string().trim().min(2).max(80).regex(/^[^=+@\-\x00-\x1f][^\x00-\x1f]*$/);
const action=z.discriminatedUnion("action",[
  z.object({action:z.literal("branch"),id:uuid.optional(),name}).strict(),
  z.object({action:z.literal("status"),id:uuid,active:z.boolean()}).strict(),
  z.object({action:z.literal("assign"),member:uuid,branch:uuid.nullable()}).strict(),
  z.object({action:z.literal("brand"),accent:z.string().regex(/^#[a-fA-F0-9]{6}$/),logo:z.string().max(720000).nullable()}).strict(),
  z.object({action:z.literal("resetBrand")}).strict(),
  z.object({action:z.literal("issueKey")}).strict(),
  z.object({action:z.literal("revokeKey")}).strict()
]);
const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
const fail=(error:string,status=400)=>json({error},status);
const denied=()=>fail("An active Premium owner account is required.",403);

export async function GET(){
  try{
    const actor=await staffOwner();
    if(!actor||!hasPremium(actor.organization))return denied();
    return json(await workspace(actor.organizationId));
  }catch{return fail("Could not load Premium tools.",503)}
}
export async function POST(req:Request) {
  try {
    if(req.headers.get("origin")!==new URL(req.url).origin || !req.headers.get("content-type")?.startsWith("application/json"))return denied();
    const actor=await staffOwner();
    if(!actor||!hasPremium(actor.organization))return denied();
    const org=actor.organizationId;
    const body=await req.text();
    if(body.length>725000)return fail("Choose a smaller image.",413);
    const checked=action.safeParse(JSON.parse(body));
    if(!checked.success)return fail("Check the form and try again.");
    const input=checked.data, db=createAdminClient();
    let secret:string|undefined;
    let result:{error:{code:string;message:string}|null};
    switch(input.action){
      case "branch":
        result=input.id?await db.from("cooperative_branches").update({name:input.name}).eq("organization_id",org).eq("id",input.id).select("id").single()
          :await db.from("cooperative_branches").insert({organization_id:org,name:input.name});
        break;
      case "status":
        result=await db.from("cooperative_branches").update({active:input.active}).eq("organization_id",org).eq("id",input.id).select("id").single();
        break;
      case "assign":{
        const member=await db.from("members").select("id").eq("organization_id",org).eq("id",input.member).maybeSingle();
        if(member.error||!member.data)return fail("Member unavailable.");
        result=input.branch?await db.from("cooperative_branch_members").upsert({member_id:input.member,organization_id:org,branch_id:input.branch},{onConflict:"member_id"})
          :await db.from("cooperative_branch_members").delete().eq("organization_id",org).eq("member_id",input.member);
        break;
      }
      case "brand":{
        let logo:string|null=null;
        if(input.logo){
          const match=/^data:image\/(png|jpeg|webp);base64,([a-zA-Z0-9+/]+=*)$/.exec(input.logo);
          if(!match)return fail("Use a PNG, JPEG or WebP logo.");
          try{
            const img=sharp(Buffer.from(match[2],"base64"),{limitInputPixels:16000000,failOn:"warning"});
            if((await img.metadata()).format!==match[1])return fail("Check the image format.");
            const png=await img.rotate().resize(144,144,{fit:"inside",withoutEnlargement:true}).png().toBuffer();
            logo="data:image/png;base64,"+png.toString("base64");
          }catch{return fail("Use a valid logo up to 512 KB and 16 megapixels.")}
        }
        result=await db.from("cooperative_branding").upsert({organization_id:org,accent:input.accent,logo},{onConflict:"organization_id"});
        break;
      }
      case "resetBrand":
        result=await db.from("cooperative_branding").delete().eq("organization_id",org);break;
      case "issueKey":
        if(!await allowAuthRequest("premium-issue:"+org,6))return fail("Please wait before issuing another key.",429);
        secret="cv_read_"+randomBytes(32).toString("hex");
        result=await db.from("cooperative_summary_keys").upsert({organization_id:org,digest:createHash("sha256").update(secret).digest("hex"),suffix:secret.slice(-6),issued_at:new Date().toISOString(),expires_at:new Date(Date.now()+90*86400000).toISOString()},{onConflict:"organization_id"});
        break;
      case "revokeKey":
        result=await db.from("cooperative_summary_keys").delete().eq("organization_id",org);break;
    }
    if(result.error){
      if(result.error.code==="23505")return fail("This branch name is taken.",409);
      if(result.error.message.includes("branch_not_empty"))return fail("Move all members before archiving this branch.",409);
      return fail("Could not save. Refresh and check the current record.",409);
    }
    await recordAdminEvent(req,actor,"premium."+input.action,"success",
      input.action==="assign"?{member:input.member,branch:input.branch}:"id" in input?{branch:input.id}:{});
    return json({saved:true,secret});
  }catch(e){return e instanceof SyntaxError?fail("Invalid form."):fail("Service unavailable. Refresh before retrying.",503)}
}
