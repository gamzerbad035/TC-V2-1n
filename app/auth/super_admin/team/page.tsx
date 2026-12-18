import { requirePlatformActor } from "@/lib/console/page-access";
import { OwnerNav } from "@/components/owner/owner-nav";
import { Team } from "@/components/desk/team";
export default async function Page() {
  const { user } = await requirePlatformActor();
  return (
    <div className="min-h-screen bg-slate-50">
      <OwnerNav user={user} />
      <main className="mx-auto max-w-6xl px-4 py-8">
        <Team />
      </main>
    </div>
  );
}
