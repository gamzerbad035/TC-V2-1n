import { requirePlatformActor } from "@/lib/console/page-access";
import { OwnerNav } from "@/components/owner/owner-nav";
import { PageHeading } from "@/components/console/page-heading";
import { PlatformSettings } from "@/components/console/platform-settings";
import { SuperAdminManagement } from "@/components/owner/super-admin-management";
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
          title="Platform settings"
          description="Manage communication availability, service notices and your platform’s support identity."
        />
        <PlatformSettings />
        <section className="mt-10">
          <h2 className="mb-4 text-xl font-semibold">Administrator access</h2>
          <SuperAdminManagement currentUserId={actor.userId} />
        </section>
      </main>
    </div>
  );
}
