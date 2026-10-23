import { requirePlatformActor } from "@/lib/console/page-access";
import { OwnerNav } from "@/components/owner/owner-nav";
import { AccountSupport } from "@/components/support/account-support";
export default async function Support() {
  const { user } = await requirePlatformActor();
  return (
    <div className="min-h-screen bg-background">
      <OwnerNav user={user} />
      <main className="mx-auto max-w-6xl p-6 space-y-6">
        <header>
          <h1 className="text-3xl font-semibold">Account & payment support</h1>
          <p className="mt-2 text-muted-foreground">
            Find cooperatives and members, review payment status and respond to
            recovery requests.
          </p>
        </header>
        <AccountSupport platform />
      </main>
    </div>
  );
}
