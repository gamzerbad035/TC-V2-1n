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
      policy.filters
        ? "id,event,outcome,actor_email,created_at,ip_address,ip_source,user_agent"
        : "id,event,outcome,actor_email,created_at",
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
    events: (data || []) as unknown as Array<{
      id: string;
      event: string;
      outcome: string;
      actor_email: string;
      created_at: string;
      ip_address?: string;
      ip_source?: string;
      user_agent?: string;
    }>,
    policy,
  };
}
