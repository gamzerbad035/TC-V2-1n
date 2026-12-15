import {sendActivitySMS} from "@/lib/activity-sms"
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { getMemberSession } from "@/lib/member-auth";
import { normalizeSavingsGoal, savingsDay } from "@/lib/savings-goal";

/** Both route contracts use the same tenant-bound creation path. */
export async function createMemberSavingsGoal(request: Request) {
  const session = await getMemberSession();
  if (!session) return NextResponse.json({ error: "Member login required" }, { status: 401 });
  let goal: ReturnType<typeof normalizeSavingsGoal>;
  try {
    goal = normalizeSavingsGoal(await request.json());
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Enter valid savings details." }, { status: 400 });
  }
  const reference = request.headers.get("Idempotency-Key");
  if (reference && !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(reference))
    return NextResponse.json({ error: "Invalid request reference. Reopen the creation form." }, { status: 400 });
  try {
    const db = createAdminClient();
    const replay = async () => {
      const { data, error } = await db.from("savings_plans").select("*")
        .eq("id", reference!).eq("member_id", session.memberId).eq("organization_id", session.organizationId).maybeSingle();
      if (error) throw error;
      return data;
    };
    const reply = (plan: any, reused = false) => {
      if (plan.plan_name !== goal.plan_name || (plan.description || null) !== goal.description ||
          Number(plan.target_amount) !== goal.target_amount || (plan.withdrawal_date || null) !== goal.withdrawal_date ||
          Boolean(plan.lock_until_target) !== goal.lock_until_target)
        return NextResponse.json({ error: "This request reference was used for different savings details." }, { status: 409 });
      return NextResponse.json({ success: true, savingsPlan: plan, plan, reused, message: "Savings goal created. Add money from your wallet when you are ready." });
    };
    if (reference) {
      const existing = await replay();
      if (existing) return reply(existing, true);
    }
    if (goal.withdrawal_date && goal.withdrawal_date < savingsDay())
      return NextResponse.json({ error: "The withdrawal date cannot be in the past." }, { status: 400 });
    const { data, error } = await db.from("savings_plans").insert({
      ...(reference ? { id: reference } : {}),
      ...goal, member_id: session.memberId, organization_id: session.organizationId,
      current_amount: 0, start_date: savingsDay(), auto_debit_enabled: false,
      auto_debit_amount: null, auto_debit_frequency: null, status: "active",
    }).select("*").single();
    if (error) {
      if (reference && error.code === "23505") {
        const existing = await replay();
        if (existing) return reply(existing, true);
      }
      console.error("Savings goal creation unavailable", { code: error.code });
      return NextResponse.json({ error: "Savings goal could not be saved. Retry with the same details." }, { status: 503 });
    }
    if(data?.id)await sendActivitySMS({org:session.organizationId,member:session.memberId,event:"savings.goal_created",reference:data.id});
    return reply(data);
  } catch {
    return NextResponse.json({ error: "Savings goal creation is unavailable. Retry with the same details." }, { status: 503 });
  }
}
