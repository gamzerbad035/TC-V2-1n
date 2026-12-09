import type { Metadata } from "next";
import Link from "@/components/shared/navigation-link";
import { ArrowLeft } from "lucide-react";
import { getAdminSession } from "@/lib/admin-auth";
import { createAdminClient } from "@/lib/supabase/server";
import { CooperativeNav } from "@/components/cooperative/cooperative-nav";
import { NewMemberForm } from "@/components/cooperative/new-member-form";
export const metadata: Metadata = {
  title: "Add member | CoovantaOS",
  description: "Create and review a cooperative membership",
};
export default async function NewMemberPage() {
  const session = await getAdminSession();
  const { data: organization, error } = await createAdminClient()
    .from("organizations")
    .select(
      "id,name,slug,email,created_at,updated_at,cooperative_id,subscription_plan,subscription_status,subscription_end_date,status",
    )
    .eq("id", session.organizationId)
    .maybeSingle();
  if (error || !organization)
    throw Error("Cooperative details could not be loaded. Please retry.");
  return (
    <div className="min-h-screen bg-muted/30">
      <CooperativeNav organization={organization} />
      <main className="mx-auto max-w-7xl space-y-7 px-4 py-8 sm:px-6">
        <header>
          <Link
            href="/auth/cooperative/members"
            className="mb-5 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-4" />
            Back to members
          </Link>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-indigo-600">
            Membership / New member
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">
            Add a member
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Bring a new member into {organization.name} with a secure, guided
            setup.
          </p>
        </header>
        <NewMemberForm organizationId={session.organizationId} />
      </main>
    </div>
  );
}
