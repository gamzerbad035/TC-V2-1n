import { requirePlatformActor } from "@/lib/console/page-access";
import { OwnerNav } from "@/components/owner/owner-nav";
import { Tickets } from "@/components/desk/work";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ ticket?: string; q?: string }>;
}) {
  const { user } = await requirePlatformActor();
  const n = Number((await searchParams).ticket);
  return (
    <div>
      <OwnerNav user={user} />
      <main className="mx-auto">
        <h1 className="mb-1 text-3xl font-semibold">Email & tickets</h1>
        <p className="mb-6 text-sm text-slate-500">
          Read customer email, assign work and follow up with your team.
        </p>
        <Tickets
          key={
            String((await searchParams).ticket || "") +
            "-" +
            String((await searchParams).q || "")
          }
          api="/api/super_admin/team"
          me="owner"
          owner
          canResolve
          query={(await searchParams).q || ""}
          initial={Number.isSafeInteger(n) && n > 0 ? n : 0}
        />
      </main>
    </div>
  );
}
