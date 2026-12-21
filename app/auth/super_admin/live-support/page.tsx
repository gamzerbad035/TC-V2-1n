import { SupportSoundControl } from "@/components/support/support-sound";
import { LiveSupport } from "@/components/support/live-support";
import { requirePlatformActor } from "@/lib/console/page-access";
import { OwnerNav } from "@/components/owner/owner-nav";
export default async function Page() {
  const { user } = await requirePlatformActor();
  return (
    <div className="min-h-screen bg-slate-50">
      <OwnerNav user={user} />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 ">
        <header>
          <h1 className="text-3xl font-semibold text-slate-900">
            Live support
          </h1>
          <p className="mt-2 text-slate-500">
            Manage conversations, connect an agent and follow every request
            through to resolution.
          </p>
        </header>
        <SupportSoundControl />
        <LiveSupport portal="platform" inbox={true} />
      </main>
    </div>
  );
}
