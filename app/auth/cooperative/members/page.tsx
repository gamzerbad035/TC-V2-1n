import { cooperativeActor } from "@/lib/console/server";
import { readRows } from "@/lib/reporting/load";
import type { DirectoryMember } from "@/lib/member-directory";
import {
  SUBSCRIPTION_PLANS,
  type SubscriptionPlan,
} from "@/lib/utils/subscription";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/server";
import { Button } from "@/components/ui/button";
import { CooperativeNav } from "@/components/cooperative/cooperative-nav";
import { MembersList } from "@/components/org/members-list";

import { FileUp, PlusCircle } from "lucide-react";
import Link from "@/components/shared/navigation-link";
import { staffSubscriptionActive } from "@/lib/staff-permissions";
import { staffOwner } from "@/lib/staff-owner";
import { ExportButton } from "@/components/cooperative/export-button";

export const dynamic = "force-dynamic";
export default async function MembersPage() {
  const actor = await cooperativeActor();
  if (!actor) redirect("/auth/login");
  const organization = actor.organization;
  const [members, owner] = await Promise.all([
    readRows<DirectoryMember>(
      createAdminClient(),
      actor.organizationId,
      "members",
      "id,member_id,first_name,last_name,full_name,email,phone,status,created_at",
    ),
    staffOwner(),
  ]);
  const pendingMembers = members.filter((m) => m.status === "pending").length;
  const canExport = staffSubscriptionActive(organization) && !!owner;
  const plan =
    SUBSCRIPTION_PLANS[organization.subscription_plan as SubscriptionPlan];
  return (
    <div className="min-h-screen">
      <CooperativeNav
        user={{ id: actor.userId, email: actor.email }}
        organization={organization}
        pendingCount={pendingMembers}
      />
      <main className="mx-auto">
        <header className="mb-4 sm:mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="mb-1 text-xs font-medium uppercase tracking-wider text-teal-700">
              Membership
            </p>
            <h1 className="text-3xl font-semibold text-[#062363]">Members</h1>
            <p className="mt-1 hidden sm:block text-sm text-slate-600">
              Open a profile to review an application or manage a member’s
              account.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {owner && (
              <Button asChild variant="outline">
                <Link href="/auth/cooperative/members/import">
                  <FileUp className="mr-2 size-4" /> Import records
                </Link>
              </Button>
            )}
            {canExport && (
              <ExportButton type="members" title="Export members" />
            )}
            {owner&&<Button asChild>
              <Link href="/auth/cooperative/invitations">
                <PlusCircle className="mr-1 size-4" />
                Invite members
              </Link>
            </Button>}
          </div>
        </header>
        <MembersList members={members} limit={plan?.maxMembers} />
      </main>
    </div>
  );
}
