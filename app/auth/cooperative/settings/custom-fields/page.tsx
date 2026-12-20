import { CooperativeNav } from "@/components/cooperative/cooperative-nav";
import { staffOwner } from "@/lib/staff-owner";
import { SectionLoading } from "@/components/shared/page-loading";
import { Suspense } from "react";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { CustomFieldsManager } from "@/components/cooperative/custom-fields-manager";

export const dynamic = "force-dynamic";

export default async function CustomFieldsPage() {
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
  // Get custom fields
  const { data: customFields } = await adminClient
    .from("custom_member_fields")
    .select("*")
    .eq("organization_id", organization.id)
    .order("display_order", { ascending: true });

  return (
    <div className="min-h-screen">
      <CooperativeNav organization={organization} user={user} />
      <main>
        <div className="mb-6">
          <h1 className="text-3xl font-bold">Custom Member Fields</h1>
          <p className="text-muted-foreground mt-2">
            Define custom fields to collect additional information from your
            members
          </p>
        </div>

        <Suspense fallback={<SectionLoading label="Loading custom fields" />}>
          <CustomFieldsManager
            organizationId={organization.id}
            initialFields={customFields || []}
          />
        </Suspense>
      </main>
    </div>
  );
}
