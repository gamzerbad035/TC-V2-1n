import { sendActivitySMS } from "@/lib/activity-sms";
import { createAdminClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const maxDuration = 300;
export async function GET(request: Request) {
  if (
    !process.env.CRON_SECRET ||
    request.headers.get("authorization") !== "Bearer " + process.env.CRON_SECRET
  )
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const db = createAdminClient();
  let after: string | null = null;
  const totals: Record<string, number> = {
    paid: 0,
    insufficient: 0,
    skipped: 0,
    manual: 0,
    review: 0,
    errors: 0,
  };
  try {
    for (;;) {
      const page = await db.rpc("loan_due_today", { p_after: after });
      if (page.error || !Array.isArray(page.data))
        throw Error("Queue unavailable");
      const rows: { instalment: string }[] = page.data;
      if (!rows.length) break;
      for (const row of rows) {
        const { data, error } = await db.rpc("collect_loan_instalment", {
          p_instalment: row.instalment,
        });
        if (error || !data || !Object.hasOwn(totals, data.status)) {
          totals.errors++;
          continue;
        }
        totals[data.status]++;
        if (
          data.reference &&
          ["paid", "insufficient", "review"].includes(data.status)
        ) {
          try {
            await sendActivitySMS({
              org: data.org,
              member: data.member,
              event:
                data.status === "paid"
                  ? "loan.repaid"
                  : "loan.repayment_failed",
              amount: Number(data.amount),
              reference: data.reference,
            });
          } catch {
            console.error("Loan collection notification unavailable");
          }
        }
      }
      after = rows[rows.length - 1].instalment;
      if (rows.length < 100) break;
    }
  } catch {
    totals.errors++;
  }
  return NextResponse.json(
    { success: !totals.errors, totals },
    { status: totals.errors ? 503 : 200 },
  );
}
