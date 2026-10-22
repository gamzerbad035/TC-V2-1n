import { isSignInEvent } from "@/lib/sign-in-location";
import { createAdminClient } from "@/lib/supabase/server";
import { cooperativeLogPolicy } from "@/lib/cooperative-plans";
export async function loadCooperativeActivity(
  organizationId: string,
  plan: string,
  outcome?: string | null,
) {
  const policy = cooperativeLogPolicy(plan),
    since = new Date(Date.now() - policy.days * 86400000).toISOString();
  let q = createAdminClient()
    .from("admin_access_events")
    .select(
      "id,event,outcome,actor_email,created_at,ip_address,ip_source,user_agent,details",
    )
    .eq("organization_id", organizationId)
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(policy.limit);
  if (policy.filters && ["success", "failure", "info"].includes(outcome || ""))
    q = q.eq("outcome", outcome);
  const { data, error } = await q;
  if (error) throw Error("Activity could not be loaded. Please retry.");
  return {
    events: (data || []).map((row) => {
      const signIn = isSignInEvent(row.event);
      const base = {
        id: row.id,
        event: row.event,
        outcome: row.outcome,
        actor_email: row.actor_email,
        created_at: row.created_at,
      };
      return policy.filters || signIn
        ? {
            ...base,
            ip_address: row.ip_address,
            ip_source: row.ip_source,
            ...(policy.filters ? { user_agent: row.user_agent } : {}),
            ...(signIn
              ? { details: { login_location: row.details?.login_location } }
              : {}),
          }
        : base;
    }) as unknown as Array<{
      id: string;
      event: string;
      outcome: string;
      actor_email: string;
      created_at: string;
      ip_address?: string;
      ip_source?: string;
      user_agent?: string;
      details?: { login_location?: unknown };
    }>,
    policy,
  };
}
