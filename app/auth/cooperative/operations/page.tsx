import { staffOwner } from "@/lib/staff-owner";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { CooperativeNav } from "@/components/cooperative/cooperative-nav";
import { Operations } from "@/components/operations/workspace";
export const dynamic = "force-dynamic";
export default async function Page() {
  const actor = await staffOwner();
  if (!actor) redirect("/auth/login");
  const {
    data: { user },
  } = await (await createClient()).auth.getUser();
  if (!user) redirect("/auth/login");
  return (
    <div className="min-h-screen bg-slate-50">
      <CooperativeNav user={user} organization={actor.organization} />
      <Operations role="owner" />
    </div>
  );
}
