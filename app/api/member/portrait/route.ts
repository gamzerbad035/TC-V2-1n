import { getMemberSession } from "@/lib/member-auth";
import { createAdminClient } from "@/lib/supabase/server";
export async function GET() {
  const m = await getMemberSession();
  const headers = {
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
    "Cross-Origin-Resource-Policy": "same-origin",
  };
  if (!m || m.requirePasswordChange)
    return new Response(null, { status: 403, headers });
  const { data } = await createAdminClient()
    .from("application_evidence")
    .select("portrait")
    .eq("organization_id", m.organizationId)
    .eq("member_id", m.memberId)
    .maybeSingle();
  return data?.portrait
    ? new Response(new Uint8Array(Buffer.from(data.portrait, "base64")), {
        headers: { ...headers, "Content-Type": "image/jpeg" },
      })
    : new Response(null, { status: 204, headers });
}
