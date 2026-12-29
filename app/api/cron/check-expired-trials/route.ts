import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { primaryRegistrationEmail } from "@/lib/cooperative-registration-notifications";
import { sendTrackedNotification } from "@/lib/notification-email";
export const dynamic = "force-dynamic";
export const maxDuration = 300;
export async function GET(request: Request) {
  if (
    !process.env.CRON_SECRET ||
    request.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`
  )
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const db = createAdminClient(),
      now = new Date().toISOString();
    try {
      const expiredDrafts=await db.from("cooperative_registration_drafts").delete().lte("expires_at",now);
      if(expiredDrafts.error)console.error("Registration draft cleanup failed");
    } catch {console.error("Registration draft cleanup unavailable");}
    const { data, error } = await db
      .from("organizations")
      .select("id")
      .in("subscription_status", ["trial", "active"])
      .or(`subscription_end_date.lte.${now},subscription_end_date.is.null`)
      .limit(1000);
    if (error) throw error;
    let expired = 0,
      fixedMissingDate = 0,
      failed = 0;
    for (const org of data || []) {
      const result = await db.rpc("expire_cooperative_subscription", {
        p_org: org.id,
      });
      if (result.error) {
        failed++;
        continue;
      }
      const row = result.data;
      if (!row) continue;
      if (row.fixed) fixedMissingDate++;
      if (!row.expired) continue;
      expired++;
      const recipient = await primaryRegistrationEmail(org.id);
      if (!recipient) {
        failed++;
        continue;
      }
      if (recipient)
        await sendTrackedNotification({
          key: `subscription-expired:${org.id}:${row.end_date || "missing"}`,
          event: "subscription.expired",
          org: org.id,
          email: recipient,
          title:
            row.plan === "trial"
              ? "Your CoovantaOS trial has ended"
              : "Your CoovantaOS subscription has ended",
          paragraphs: [
            row.name,
            "Choose a paid plan from Subscription in your cooperative account to continue. Your existing records remain saved.",
          ],
        });
    }
    return NextResponse.json(
      {
        success: failed === 0,
        results: {
          processed: data?.length || 0,
          expired,
          fixedMissingDate,
          failed,
        },
      },
      { status: failed ? 503 : 200 },
    );
  } catch {
    return NextResponse.json(
      { error: "Subscription expiry check unavailable. Please retry." },
      { status: 503 },
    );
  }
}
export async function POST(request: Request) {
  return GET(request);
}
