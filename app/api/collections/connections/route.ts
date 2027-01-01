import {enrolment} from "@/lib/enrolment"
import { staffOwner } from "@/lib/staff-owner";
import { createAdminClient } from "@/lib/supabase/server";
import { validGateway, parseKeys } from "@/lib/collections/provider";
import { reply, sameOrigin, liveAllowed } from "@/lib/collections/access";
export const dynamic = "force-dynamic";
export async function GET() {
  const a = await staffOwner();
  if (!a)
    return reply(
      { error: "Only the cooperative owner can manage gateways." },
      403,
    );
  const { data, error } = await createAdminClient()
    .from("collection_connections")
    .select("id,gateway,environment,enabled")
    .eq("organization_id", a.organizationId)
    .is("retired_at", null);
  return error
    ? reply({ error: "Could not load connections." }, 503)
    : reply({ connections: data, live: await liveAllowed(a.organizationId) });
}
export async function POST(req: Request) {
  if (!sameOrigin(req))
    return reply(
      { error: "Open payment settings on your cooperative website." },
      403,
    );
  const a = await staffOwner();
  if (!a) return reply({ error: "Owner required." }, 403);
  const db = createAdminClient(),
    org = a.organizationId;
  const policy=await enrolment(org);
  if(!policy?.approved||policy.managed||policy.request==="managed")return reply({error:"Check administrative approval and payment management status."},403);
  try {
    const { gateway, environment, action, keys, id, confirm } =
      await req.json();
    if (!validGateway(gateway) || !["sandbox", "live"].includes(environment))
      return reply({ error: "Select a valid connection." }, 400);
    if (
      action !== "disable" &&
      environment === "live" &&
      !(await liveAllowed(org))
    )
      return reply(
        {
          error:
            "Live setup requires an approved cooperative and a live wallet on the production site.",
        },
        403,
      );
    if (action === "save") {
      let credentials;
      try {
        credentials = parseKeys(gateway, environment === "sandbox", keys);
      } catch {
        return reply(
          { error: "Check all required fields and the selected environment." },
          400,
        );
      }
      const { error } = await db.rpc("save_collection_connection", {
        p_org: org,
        p_actor: a.userId,
        p_gateway: gateway,
        p_environment: environment,
        p_keys: credentials,
      });
      if (error) throw Error();
      return reply({
        message:
          "Saved securely. Saving credentials does not enable live checkout.",
      });
    }
    if (
      environment !== "live" ||
      !["enable", "disable"].includes(action) ||
      !id ||
      (action === "enable" && confirm !== true)
    )
      return reply({ error: "Confirm the connection before enabling." }, 400);
    const { data, error } = await db
      .from("collection_connections")
      .update({
        enabled: action === "enable",
        changed_at: new Date().toISOString(),
        changed_by: a.userId,
      })
      .eq("organization_id", org)
      .eq("id", id)
      .eq("gateway", gateway)
      .eq("environment", "live")
      .is("retired_at", null)
      .select("id")
      .maybeSingle();
    if (error || !data) throw Error();
    return reply({
      message:
        action === "enable"
          ? "Live checkout enabled."
          : "New checkouts disabled. Previous payments can still be verified.",
    });
  } catch {
    return reply(
      {
        error:
          "Could not change this connection. Reload settings and try again.",
      },
      409,
    );
  }
}
