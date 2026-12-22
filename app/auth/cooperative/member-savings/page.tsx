import { savingsQueue } from "@/lib/cooperative-work-queue";
import { walletMode } from "@/lib/cooperative-wallet";
import Link from "@/components/shared/navigation-link";
import { SavingsNavigation } from "@/components/cooperative/savings-navigation";
import { SavingsScheduleMonitor } from "@/components/cooperative/savings-schedule-monitor";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { redirect } from "next/navigation";
import { staffOwner } from "@/lib/staff-owner";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { CooperativeNav } from "@/components/cooperative/cooperative-nav";
import { MemberSavingsActivity } from "@/components/cooperative/member-savings-activity";
export default async function MemberSavingsPage() {
  const actor = await staffOwner();
  if (!actor) redirect("/auth/login");
  const {
    data: { user },
  } = await (await createClient()).auth.getUser();
  if (!user) redirect("/auth/login");
  const { data: organization, error } = await createAdminClient()
    .from("organizations")
    .select("*")
    .eq("id", actor.organizationId)
    .single();
  if (error || !organization) throw Error("Cooperative details unavailable");
  const mode = await walletMode(actor.organizationId).catch(() => null);
  const counts = await savingsQueue(
    createAdminClient(),
    actor.organizationId,
    mode,
  );
  return (
    <div className="min-h-screen bg-background">
      <CooperativeNav user={user} organization={organization} />
      <main className="mx-auto max-w-6xl space-y-6 p-4 sm:p-8">
        <SavingsNavigation current="member-savings" />
        <header>
          <h1 className="text-3xl font-semibold">Member savings</h1>
          <p className="mt-2 text-muted-foreground">
            Manage personal goals here. Use Programmes to set shared saving
            terms and Enrolments to follow member contributions.
          </p>
        </header>
        {mode === "test" && (
          <p className="text-sm text-amber-800">
            Test mode · Simulated savings
          </p>
        )}
        <section
          aria-label="Withdrawal queues"
          className="grid gap-3 sm:grid-cols-3"
        >
          {(
            [
              [
                "Personal requests",
                counts.personal,
                "withdrawal-requests",
                "Review and approve or decline",
              ],
              [
                "Ready for release",
                counts.releases,
                "withdrawal-requests?view=release",
                "Confirm transfer to member wallet",
              ],
              [
                "Programme requests",
                counts.programme,
                "savings-requests",
                "Approval credits the member wallet",
              ],
            ] as const
          ).map(([label, n, path, hint]) => (
            <Link
              key={path}
              href={"/auth/cooperative/" + path}
              className="rounded-xl border bg-white p-4 hover:border-blue-400"
            >
              <div className="flex items-center justify-between gap-2 text-sm font-medium">
                {label}
                <span className="text-blue-700">→</span>
              </div>
              <strong className="my-1 block text-xl tabular-nums text-blue-800">
                {n ?? "Unavailable"}
              </strong>
              <p className="text-xs text-slate-600">{hint}</p>
            </Link>
          ))}
        </section>
        {counts.legacy !== 0 && (
          <Link
            href="/auth/cooperative/withdrawal-requests?view=reconcile"
            className="block text-sm font-medium text-amber-800"
          >
            Reconcile older withdrawal requests (
            {counts.legacy ?? "count unavailable"}) →
          </Link>
        )}
        <Tabs defaultValue="goals">
          <TabsList>
            <TabsTrigger value="goals">Goals & activity</TabsTrigger>
            <TabsTrigger value="schedules">Automatic savings</TabsTrigger>
          </TabsList>
          <TabsContent value="goals" className="pt-4">
            <MemberSavingsActivity />
          </TabsContent>
          <TabsContent value="schedules" className="pt-4">
            <SavingsScheduleMonitor />
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}
