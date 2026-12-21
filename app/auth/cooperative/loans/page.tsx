import { staffOwner } from "@/lib/staff-owner";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { CooperativeNav } from "@/components/cooperative/cooperative-nav";
import { LoanDesk } from "@/components/loans/loan-desk";
export const dynamic = "force-dynamic";
export default async function LoanManagement() {
  const actor = await staffOwner();
  if (!actor) redirect("/auth/login");
  const {
    data: { user },
  } = await (await createClient()).auth.getUser();
  if (!user) redirect("/auth/login");
  return (
    <div className="min-h-screen bg-slate-50">
      <CooperativeNav
        user={user}
        organization={actor.organization}
        pendingCount={0}
      />
      <main className="mx-auto max-w-7xl p-4 md:p-8">
        <LoanDesk owner />
      </main>
    </div>
  );
}
