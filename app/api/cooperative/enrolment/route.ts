import { staffOwner } from "@/lib/staff-owner";
import { enrolment, reply } from "@/lib/enrolment";
import { createAdminClient } from "@/lib/supabase/server";
import { hasSameRequestOrigin } from "@/lib/request-origin";
async function handle(req: Request) {
  const a = await staffOwner();
  if (!a) return reply({ error: "Owner access required." }, 403);
  if (req.method === "POST") {
    if (
      !req.headers.get("origin") ||
      !hasSameRequestOrigin(req) ||
      process.env.VERCEL_ENV === "preview"
    )
      return reply({ error: "Use your cooperative portal." }, 403);
    const b = await req.json().catch(() => null);
    if (
      b?.org !== a.organizationId ||
      !["bvn", "own", "managed", "cancel"].includes(b?.action) ||
      b.confirm !== true ||
      (b.action === "bvn" && typeof b.value !== "boolean")
    )
      return reply({ error: "Check your selection." }, 400);
    const { data, error } = await createAdminClient().rpc("set_enrolment", {
      p_org: a.organizationId,
      p_actor: a.userId,
      p_action: b.action,
      p_value: b.action === "bvn" ? b.value : null,
    });
    if (error || !data)
      return reply(
        {
          error:
            "Could not update settings. Check approval and reload to see the latest status.",
        },
        409,
      );
  }
  const policy = await enrolment(a.organizationId);
  return policy
    ? reply({ policy })
    : reply({ error: "Could not read payment setup." }, 503);
}
export { handle as GET, handle as POST };
