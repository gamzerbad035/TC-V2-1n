import { requirePlatformActor } from "@/lib/console/page-access";
import { OwnerNav } from "@/components/owner/owner-nav";
import { PackagePricing } from "@/components/owner/package-pricing";

export default async function Page() {
  const { user } = await requirePlatformActor();
  return (
    <div className="min-h-screen">
      <OwnerNav user={user} />
      <main className="mx-auto">
        <PackagePricing />
      </main>
    </div>
  );
}
