import { requirePlatformActor } from "@/lib/console/page-access";
import { OwnerNav } from "@/components/owner/owner-nav";
import { PageHeading } from "@/components/console/page-heading";
import { ActivityLog } from "@/components/console/activity-log";
export const dynamic = "force-dynamic";
export default async function Page() {
  const actor = await requirePlatformActor();
  const { user } = actor;
  return (
    <div className="min-h-screen">
      <OwnerNav user={user} />
      <main className="mx-auto">
        <PageHeading
          eyebrow="Platform administration"
          title="Access & activity"
          description="Review administrator sign-ins, verification failures and platform actions with timestamps and request details."
        />
        <ActivityLog />
      </main>
    </div>
  );
}
