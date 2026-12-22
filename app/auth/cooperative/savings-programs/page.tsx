import { SavingsNavigation } from "@/components/cooperative/savings-navigation";
import { redirect } from "next/navigation";
import { staffOwner } from "@/lib/staff-owner";
import { createAdminClient } from "@/lib/supabase/server";
import { CooperativeNav } from "@/components/cooperative/cooperative-nav";
import { SavingsProgramsManager } from "@/components/cooperative/savings-programs-manager";
export default async function Page() {
  const a = await staffOwner();
  if (!a) redirect("/auth/login");
  const { data: org, error } = await createAdminClient()
    .from("organizations")
    .select("*")
    .eq("id", a.organizationId)
    .single();
  if (error || !org) throw Error("Your cooperative is unavailable.");
  return (
    <div className="min-h-screen bg-slate-50">
      <CooperativeNav organization={org} />
      <main className="mx-auto max-w-6xl p-4 sm:p-8">
        <SavingsNavigation current="savings-programs" />
        <SavingsProgramsManager organizationId={org.id} />
      </main>
    </div>
  );
}
