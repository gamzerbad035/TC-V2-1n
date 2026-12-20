import { redirect } from "next/navigation";
import { cooperativeActor } from "@/lib/console/server";
import { staffOwner } from "@/lib/staff-owner";
import { staffSubscriptionActive } from "@/lib/staff-permissions";
import { CooperativeNav } from "@/components/cooperative/cooperative-nav";
import { MemberLedger } from "@/components/cooperative/member-ledger";
import { loadRecords } from "@/lib/reporting/load";
import { total } from "@/lib/reporting/records";
export const dynamic = "force-dynamic";
export default async function Page() {
  const actor = await cooperativeActor();
  if (!actor) redirect("/auth/login");
  const [data, owner] = await Promise.all([
    loadRecords(actor.organizationId).catch(() => null),
    staffSubscriptionActive(actor.organization) ? staffOwner() : null,
  ]);
  return (
    <div className="min-h-screen">
      <CooperativeNav organization={actor.organization} />
      <main className="mx-auto">
        {data ? (
          <MemberLedger
            mode={data.mode}
            entries={data.entries.filter((e) => e.scope === "member")}
            balance={total(Array.from(data.balances.values()), (n) => n)}
            canExport={!!owner}
          />
        ) : (
          <p role="alert">
            Member transactions could not be loaded. Refresh to try again.
          </p>
        )}
      </main>
    </div>
  );
}
