import { NextResponse } from "next/server";
import { cooperativeActor } from "@/lib/console/server";
import { createAdminClient } from "@/lib/supabase/server";
import { billingUsage } from "@/lib/subscription-billing";
export async function GET() {
  try {
    const actor = await cooperativeActor();
    if (!actor)
      return NextResponse.json({ error: "Sign in required" }, { status: 401 });
    const [usage, invoices] = await Promise.all([
      billingUsage(actor.organizationId),
      createAdminClient()
        .from("cooperative_subscription_invoices")
        .select(
          "id,purpose,reference,target_plan,amount_kobo,original_amount_kobo,status,mode,created_at,effective_start,effective_end,authorization_url,result",
        )
        .eq("organization_id", actor.organizationId)
        .neq("status", "draft")
        .order("created_at", { ascending: false })
        .limit(15),
    ]);
    if (invoices.error) throw Error("Payment history unavailable");
    return NextResponse.json(
      {
        organization: actor.organization,
        usage,
        invoices: invoices.data,
        configured: !!process.env.PAYSTACK_SECRET_KEY,
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch {
    return NextResponse.json(
      { error: "Subscription details unavailable. Retry before paying." },
      { status: 503 },
    );
  }
}
