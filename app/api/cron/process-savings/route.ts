import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { sendActivitySMS } from "@/lib/activity-sms";
export const dynamic = "force-dynamic";
export const maxDuration = 300;
export async function GET(request: Request) {
  if (
    !process.env.CRON_SECRET ||
    request.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`
  )
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const db = createAdminClient();
    let completed = 0,
      skipped = 0;
    const alerts: any[] = [];
    for (let i = 0; i < 10; i++) {
      const { data, error } = await db.rpc("run_due_savings_schedules", {
        p_limit: 100,
      });
      if (error) throw error;
      for (const r of data?.items || []) {
        if (r.status === "completed") {
          completed++;
          alerts.push(r);
        } else {
          skipped++;
          if (r.id && r.organization_id && r.member_id) alerts.push(r);
        }
      }
      if (!data || data.scanned < 100) break;
    }
    await Promise.allSettled(
      alerts.map((r) =>
        sendActivitySMS({
          org: r.organization_id,
          member: r.member_id,
          event:
            r.status === "skipped"
              ? "savings.schedule_failed"
              : r.kind === "goal"
                ? "savings.deposit"
                : "savings.contributed",
          reference: r.id,
          amount: Number(r.amount),
          mode: r.mode,
        }),
      ),
    );
    return NextResponse.json({ success: true, completed, skipped });
  } catch {
    return NextResponse.json(
      {
        error:
          "Savings scheduler could not complete. Committed deductions remain recorded; retry safely.",
      },
      { status: 503 },
    );
  }
}
