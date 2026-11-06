import { NextResponse } from "next/server";
import { staffOwner } from "@/lib/staff-owner";
import { createAdminClient } from "@/lib/supabase/server";
import { walletMode } from "@/lib/cooperative-wallet";
export async function GET(request: Request) {
  try {
    const actor = await staffOwner();
    if (!actor)
      return NextResponse.json(
        { error: "Cooperative owner required" },
        { status: 403 },
      );
    const params = new URL(request.url).searchParams,
      q = (params.get("q") || "").trim(),
      page = Number(params.get("page") || "0");
    if (
      q.length > 80 ||
      !Number.isSafeInteger(page) ||
      page < 0 ||
      (q && !/^[\w -]+$/.test(q))
    )
      return NextResponse.json(
        { error: "Enter a valid member ID or name" },
        { status: 400 },
      );
    const db = createAdminClient();
    let ids: string[] | null = null;
    if (q) {
      const r = await db
        .from("members")
        .select("id")
        .eq("organization_id", actor.organizationId)
        .or(`member_id.ilike.%${q}%,full_name.ilike.%${q}%`)
        .limit(100);
      if (r.error) throw r.error;
      ids = (r.data || []).map((m) => m.id);
      if (!ids.length)
        return NextResponse.json({ schedules: [], hasMore: false });
    }
    let query = db
      .from("savings_schedules")
      .select(
        "id,member_id,target_kind,target_id,amount,frequency,start_date,end_date,next_run_date,status,last_run_date,last_result,members(full_name,member_id)",
      )
      .eq("organization_id", actor.organizationId)
      .eq("financial_mode", await walletMode(actor.organizationId))
      .order("created_at", { ascending: false })
      .range(page * 50, page * 50 + 50);
    if (ids) query = query.in("member_id", ids);
    const { data, error } = await query;
    if (error) throw error;
    const rows = (data || []).slice(0, 50);
    const goals = rows
        .filter((r) => r.target_kind === "goal")
        .map((r) => r.target_id),
      programmes = rows
        .filter((r) => r.target_kind === "programme")
        .map((r) => r.target_id);
    const [g, e] = await Promise.all([
      goals.length
        ? db
            .from("savings_plans")
            .select("id,plan_name")
            .eq("organization_id", actor.organizationId)
            .in("id", goals)
        : Promise.resolve({ data: [], error: null }),
      programmes.length
        ? db
            .from("member_program_enrollments")
            .select("id,savings_programs(program_name)")
            .eq("organization_id", actor.organizationId)
            .in("id", programmes)
        : Promise.resolve({ data: [], error: null }),
    ]);
    if (g.error || e.error) throw Error("Savings target lookup unavailable");
    const names = new Map<string, string>([
      ...(g.data || []).map(
        (r: any) => [r.id, r.plan_name] as [string, string],
      ),
      ...(e.data || []).map(
        (r: any) =>
          [r.id, r.savings_programs?.program_name] as [string, string],
      ),
    ]);
    return NextResponse.json(
      {
        schedules: rows.map((r) => ({
          ...r,
          target_name: names.get(r.target_id) || "Savings target unavailable",
        })),
        hasMore: (data || []).length > 50,
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch {
    return NextResponse.json(
      {
        error: "Scheduled savings activity could not be loaded. Please retry.",
      },
      { status: 503 },
    );
  }
}
