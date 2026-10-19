import { requirePlatformActor } from "@/lib/console/page-access";
import { OwnerNav } from "@/components/owner/owner-nav";
import { PageHeading } from "@/components/console/page-heading";
import { Communications } from "@/components/console/communications";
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
          title="Communications centre"
          description="Keep cooperatives informed with service notices, maintenance updates and accountable email delivery."
        />
        <Communications scope="platform" />
      </main>
    </div>
  );
}
