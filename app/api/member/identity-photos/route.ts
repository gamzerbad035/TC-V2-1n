import {photo} from "@/lib/credential-photo";
import { getMemberSession } from "@/lib/member-auth";
import { hasSameRequestOrigin } from "@/lib/request-origin";
import { allowAuthRequest } from "@/lib/auth-actions";
import { createAdminClient } from "@/lib/supabase/server";

const fail = (error: string, status = 400) => Response.json({error}, {status});
export async function POST(req:Request) {
  if (process.env.VERCEL_ENV!=="production" || !req.headers.get("origin") || !hasSameRequestOrigin(req))
    return fail("Open your cooperative portal to submit photos.",403);
  const m=await getMemberSession();
  if(!m || m.requirePasswordChange || !["active","approved"].includes(m.status)) return fail("Active membership required.",403);
  if (!req.headers.get("content-type")?.startsWith("multipart/form-data") || Number(req.headers.get("content-length"))>4_100_000)
    return fail("Use two photos of up to 2 MB each.",413);
  if(!await allowAuthRequest("member-photos:"+m.organizationId+":"+m.memberId,4)) return fail("Please wait before resubmitting.",429);
  let selfie,document,birth;
  try {
    const form=await req.formData();
    birth=String(form.get("birth")||"");
    if (form.get("consent")!=="yes" || !/^\d{4}-\d{2}-\d{2}$/.test(birth) ||
        !Number.isFinite(Date.parse(birth)) || new Date(birth).toISOString().slice(0,10)!==birth)
      return fail("Confirm consent and enter your date of birth.");
    selfie=await photo(form.get("selfie"));
    document=await photo(form.get("document"));
    if(selfie===document) return fail("Use a separate selfie and photo ID.");
  } catch {
    return fail("Use a clear JPEG, PNG or WebP for each photo, up to 2 MB each and at least 240 pixels on each side.");}
  const {error}=await createAdminClient().rpc("submit_remote_identity",{p_org:m.organizationId,p_member:m.memberId,p_birth:birth,p_selfie:selfie,p_document:document});
  if (error) return fail(error.code==="P0001"?error.message:"Submission could not be confirmed. Refresh before retrying.",409);
  return Response.json({saved:true},{headers:{"Cache-Control":"private, no-store"}});
}
