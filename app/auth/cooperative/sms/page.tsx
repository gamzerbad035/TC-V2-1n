import {staffSubscriptionActive} from "@/lib/staff-permissions";
import { cooperativeActor } from "@/lib/console/server";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/server";
import { CooperativeNav } from "@/components/cooperative/cooperative-nav";
import { UpgradeRequired } from "@/components/cooperative/upgrade-required";
import { SMSManager } from "@/components/cooperative/sms-manager";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { getSubscriptionLimits } from "@/lib/utils/subscription-access";

export const dynamic = "force-dynamic";
export default async function SMSPage() {
  const actor = await cooperativeActor();
  if (!actor) redirect("/auth/login");
  const db = createAdminClient();
  const { data: organization, error } = await db
    .from("organizations")
    .select("*")
    .eq("id", actor.organizationId)
    .maybeSingle();
  if (error || !organization)
    throw Error("Cooperative details could not be loaded. Please retry.");
  const limits = getSubscriptionLimits(organization.subscription_plan);
  if (!staffSubscriptionActive(organization) || !limits.hasSMSNotifications)
    return (
      <div className="min-h-screen bg-background">
        <CooperativeNav organization={organization} />
        <main className="mx-auto max-w-7xl p-6">
          <UpgradeRequired feature="SMS messaging" />
        </main>
      </div>
    );
  // Administrative reads use the already verified tenant, including owners with multiple cooperative memberships.
  const [membersResult, historyResult] = await Promise.all([
    db
      .from("members")
      .select("id,full_name,phone,email,member_id")
      .eq("organization_id", actor.organizationId)
      .in("status", ["active", "approved"])
      .order("full_name"),
    db
      .from("admin_access_events")
      .select("id,created_at,actor_email,details")
      .eq("organization_id", actor.organizationId)
      .eq("event", "sms.dispatch")
      .order("created_at", { ascending: false })
      .limit(20),
  ]);
  const members = membersResult.data || [];
  const configured =
    !!process.env.TERMII_API_KEY && !!process.env.TERMII_SENDER_ID;
  return (
    <div className="min-h-screen bg-background">
      <CooperativeNav organization={organization} />
      <main className="mx-auto max-w-7xl space-y-6 p-6">
        {!configured && (
          <Alert>
            <AlertDescription>
              SMS delivery is currently unavailable. Contact platform support to
              enable it.
            </AlertDescription>
          </Alert>
        )}
        {membersResult.error && (
          <Alert variant="destructive">
            <AlertDescription>
              Member contacts could not be loaded. Refresh this page to retry.
            </AlertDescription>
          </Alert>
        )}
        {historyResult.error && (
          <Alert variant="destructive">
            <AlertDescription>
              SMS history could not be loaded. Refresh this page to retry.
            </AlertDescription>
          </Alert>
        )}
        <SMSManager
          organizationId={actor.organizationId}
          organizationName={organization.name}
          members={members}
          smsHistory={(historyResult.data || []).map((row) => ({
            id: row.id,
            created_at: row.created_at,
            title: row.details?.title || "SMS notification",
            message: row.details?.message || "",
            status: row.details?.status || "unknown",
            sender_name: row.actor_email || "Administrator",
            target_audience:
              row.details?.target_audience || "Recorded recipients",
          }))}
          senderName={organization.name}
          disabled={!configured || !!membersResult.error}
        />
      </main>
    </div>
  );
}
