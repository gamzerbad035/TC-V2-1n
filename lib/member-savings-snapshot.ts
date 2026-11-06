import { createAdminClient } from "@/lib/supabase/server";
export async function memberSavingsSnapshot(
  org: string,
  member?: string,
  search = "",
  offset = 0,
  limit = 100,
) {
  const { data, error } = await createAdminClient().rpc(
    "member_savings_snapshot",
    {
      p_org: org,
      p_member: member || null,
      p_search: search,
      p_offset: offset,
      p_limit: limit,
    },
  );
  if (error || !data || !Array.isArray(data.plans))
    throw Error("Savings records are temporarily unavailable. Please retry.");
  return data as {
    mode: "test" | "live";
    plans: Record<string, any>[];
    total: number;
    hasMore: boolean;
  };
}

export async function savingsRequestBalances(
  org: string,
  requests: Record<string, any>[],
) {
  const ids = [
    ...new Set(requests.map((r) => r.savings_plan_id).filter(Boolean)),
  ];
  if (!ids.length) return requests;
  const { data, error } = await createAdminClient().rpc(
    "savings_goal_balances",
    { p_org: org, p_plans: ids },
  );
  if (error) throw Error("Savings balances unavailable");
  const balances = new Map(
    (data || []).map((r: any) => [r.id, Number(r.current_amount)]),
  );
  return requests.map((r) => ({
    ...r,
    savings_plans: r.savings_plans
      ? {
          ...r.savings_plans,
          current_amount: balances.get(r.savings_plan_id) ?? null,
        }
      : null,
  }));
}
