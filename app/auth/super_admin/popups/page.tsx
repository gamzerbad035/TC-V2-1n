import { Marketing } from "@/components/marketing/marketing";

import { requirePlatformActor } from "@/lib/console/page-access";
import { OwnerNav } from "@/components/owner/owner-nav";
export default async function Page() {
  const { user } = await requirePlatformActor();
  return (
    <div className="min-h-screen bg-slate-50">
      <OwnerNav user={user} />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 ">
        <Marketing popupsOnly />
      </main>
    </div>
  );
}
