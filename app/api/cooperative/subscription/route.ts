import { smsUsage } from "@/lib/sms";
import { getSubscriptionLimits } from "@/lib/utils/subscription-access";
import { NextResponse } from "next/server";
import { cooperativeActor } from "@/lib/console/server";
import { createAdminClient } from "@/lib/supabase/server";
export async function GET(request: Request) {
  const actor = await cooperativeActor();
  if (!actor)
    return NextResponse.json(
      { error: "Cooperative sign in required" },
      { status: 401 },
    );
  const submitted = new URL(request.url).searchParams.get("organizationId");
  if (submitted && submitted !== actor.organizationId)
    return NextResponse.json(
      { error: "Organization mismatch" },
      { status: 403 },
    );
  const db = createAdminClient(),
    org = actor.organizationId;
  const [organization, members, admins] = await Promise.all([
    db
      .from("organizations")
      .select(
        "subscription_plan,subscription_status,subscription_start_date,subscription_end_date",
      )
      .eq("id", org)
      .single(),
    db
      .from("members")
      .select("*", { count: "exact", head: true })
      .eq("organization_id", org)
      .eq("status", "active"),
    db
      .from("organization_admins")
      .select("*", { count: "exact", head: true })
      .eq("organization_id", org),
  ]);
  if (organization.error || !organization.data || members.error || admins.error)
    return NextResponse.json(
      { error: "Subscription details could not be loaded. Please retry." },
      { status: 503 },
    );
  const o = organization.data;
  const { hasSMSNotifications, smsLimit } = getSubscriptionLimits(
    o.subscription_plan,
  );
  const smsUsed = hasSMSNotifications ? await smsUsage(org) : null;
  return NextResponse.json({
    plan: o.subscription_plan,
    status: o.subscription_status,
    startDate: o.subscription_start_date,
    endDate: o.subscription_end_date,
    memberCount: members.count ?? 0,
    adminCount: admins.count ?? 0,
    smsUsed,
    smsLimit,
    smsUsageAvailable: smsUsed !== null,
  });
}
