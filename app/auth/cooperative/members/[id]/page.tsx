import type { Member } from "@/lib/types";
import { publicMember } from "@/lib/public-member";
import { CooperativeNav } from "@/components/cooperative/cooperative-nav";
import { staffOwner } from "@/lib/staff-owner";
import { createAdminClient } from "@/lib/supabase/server";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { MemberEditForm } from "@/components/org/member-edit-form";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function MemberEditPage({ params }: PageProps) {
  const { id } = await params;
  const actor = await staffOwner();
  if (!actor) redirect("/auth/login");
  const adminClient = createAdminClient();
  const {
    data: { user },
  } = await (await createClient()).auth.getUser();
  if (!user) redirect("/auth/login");
  const { data: organization, error } = await adminClient
    .from("organizations")
    .select("*")
    .eq("id", actor.organizationId)
    .single();
  if (error || !organization)
    throw Error("Cooperative details unavailable. Refresh to try again.");
  const { data: member } = await adminClient
    .from("members")
    .select("*")
    .eq("id", id)
    .eq("organization_id", actor.organizationId)
    .maybeSingle();

  if (!member) {
    redirect("/auth/cooperative/members");
  }

  return (
    <div className="min-h-screen">
      <CooperativeNav organization={organization} user={user} />
      <main>
        <div className="mx-auto max-w-4xl">
          <MemberEditForm
            member={publicMember(member) as Member}
            organizationId={actor.organizationId}
          />
        </div>
      </main>
    </div>
  );
}
