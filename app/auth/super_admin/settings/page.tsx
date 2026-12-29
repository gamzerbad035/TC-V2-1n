import { requirePlatformActor } from "@/lib/console/page-access";
import { OwnerNav } from "@/components/owner/owner-nav";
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
        <div className="mx-auto max-w-6xl space-y-6 pb-24">
          <header>
            <p className="mb-2 text-xs font-medium uppercase tracking-widest text-blue-700">Administration</p>
            <h1 className="text-2xl font-semibold text-slate-950 sm:text-3xl">Platform settings</h1>
            <p className="mt-2 text-sm leading-6 text-slate-600">Manage shared settings for all cooperatives and control administrator access.</p>
          </header>
          <PlatformSettings administrators={<SuperAdminManagement currentUserId={actor.userId} />} />
        </div>
      </main>
    </div>
  );
}
