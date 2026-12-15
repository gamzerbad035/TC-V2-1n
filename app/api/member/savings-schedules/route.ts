import { sendActivitySMS } from "@/lib/activity-sms";
import { confirmMemberActionPassword } from "@/lib/member-action-password";
import { NextResponse } from "next/server";
import { getMemberSession } from "@/lib/member-auth";
import { createAdminClient } from "@/lib/supabase/server";
import { walletMode } from "@/lib/cooperative-wallet";
export async function GET(request: Request) {
  try {
    const s = await getMemberSession();
    if (!s)
      return NextResponse.json(
        { error: "Member sign-in required" },
        { status: 401 },
      );
    const p = new URL(request.url).searchParams,
      kind = p.get("kind"),
      target = p.get("target");
    if (
      !["goal", "programme"].includes(kind || "") ||
      !/^[a-f0-9-]{36}$/i.test(target || "")
    )
      return NextResponse.json(
        { error: "Valid savings target required" },
        { status: 400 },
      );
    const db = createAdminClient();
    const { data, error } = await db
      .from("savings_schedules")
      .select(
        "id,amount,frequency,start_date,end_date,next_run_date,status,last_run_date,last_result",
      )
      .eq("organization_id", s.organizationId)
      .eq("member_id", s.memberId)
      .eq("target_kind", kind)
      .eq("target_id", target)
      .eq("financial_mode", await walletMode(s.organizationId))
      .maybeSingle();
    if (error) throw error;
    let attempts: any[] = [];
    if (data) {
      const r = await db
        .from("savings_schedule_attempts")
        .select("id,scheduled_for,status,amount,reason,created_at")
        .eq("schedule_id", data.id)
        .order("created_at", { ascending: false })
        .limit(10);
      if (r.error) throw r.error;
      attempts = r.data || [];
    }
    return NextResponse.json(
      { schedule: data, attempts },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch {
    return NextResponse.json(
      { error: "Automatic savings could not be loaded. Please retry." },
      { status: 503 },
    );
  }
}
export async function POST(request: Request) {
  try {
    const s = await getMemberSession();
    if (!s)
      return NextResponse.json(
        { error: "Member sign-in required" },
        { status: 401 },
      );
    const b = await request.json(),
      db = createAdminClient();
    if (b.action === "pause") {
      if (!/^[a-f0-9-]{36}$/i.test(b.id || ""))
        return NextResponse.json(
          { error: "Valid schedule required" },
          { status: 400 },
        );
      const { data, error } = await db.rpc("pause_savings_schedule", {
        p_org: s.organizationId,
        p_member: s.memberId,
        p_id: b.id,
      });
      if (error) throw error;
      if (!data)
        return NextResponse.json(
          { error: "Schedule not found" },
          { status: 404 },
        );
      await sendActivitySMS({
        org: s.organizationId,
        member: s.memberId,
        event: "savings.schedule_paused",
        reference: b.id + "-" + new Date().toISOString().slice(0, 10),
      });
      return NextResponse.json({ success: true });
    }
    if (
      !["goal", "programme"].includes(b.kind) ||
      !/^[a-f0-9-]{36}$/i.test(b.target || "") ||
      typeof b.amount !== "number" ||
      !Number.isFinite(b.amount) ||
      b.amount <= 0 ||
      Math.abs(b.amount * 100 - Math.round(b.amount * 100)) > 0.000001 ||
      !["daily", "weekly", "monthly"].includes(b.frequency) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(b.start || "") ||
      (b.end && !/^\d{4}-\d{2}-\d{2}$/.test(b.end)) ||
      b.consent !== true
    )
      return NextResponse.json(
        {
          error: "Confirm an amount, frequency, dates and your authorization.",
        },
        { status: 400 },
      );
    const denied = await confirmMemberActionPassword(s, b.password);
    if (denied) return denied;
    const { data, error } = await db.rpc("configure_savings_schedule", {
      p_org: s.organizationId,
      p_member: s.memberId,
      p_kind: b.kind,
      p_target: b.target,
      p_amount: b.amount,
      p_frequency: b.frequency,
      p_start: b.start,
      p_end: b.end || null,
      p_consent: true,
    });
    if (error)
      return NextResponse.json(
        {
          error:
            error.code === "P0001"
              ? error.message
              : "Schedule could not be saved. Check your dates.",
        },
        { status: 400 },
      );
    if (data?.id)
      await sendActivitySMS({
        org: s.organizationId,
        member: s.memberId,
        event: "savings.schedule_saved",
        reference: data.id + "-" + data.version,
        mode: data.financial_mode,
        amount: b.amount,
      });
    return NextResponse.json({ success: true, schedule: data });
  } catch {
    return NextResponse.json(
      { error: "Automatic savings could not be updated. Please retry." },
      { status: 503 },
    );
  }
}
