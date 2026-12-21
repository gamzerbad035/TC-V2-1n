import { getAdminSession } from "@/lib/admin-auth";
import { publicMember } from "@/lib/public-member";
import type { Member } from "@/lib/types";
import { redirect } from "next/navigation";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { CooperativeNav } from "@/components/cooperative/cooperative-nav";
import { MembersList } from "@/components/org/members-list";
import { MemberStatistics } from "@/components/cooperative/member-statistics";
import { FileUp, PlusCircle } from "lucide-react";
import Link from "@/components/shared/navigation-link";
import { staffSubscriptionActive } from "@/lib/staff-permissions";
import { staffOwner } from "@/lib/staff-owner";
import { ExportButton } from "@/components/cooperative/export-button";
import type { SubscriptionPlan } from "@/lib/utils/subscription";

export const dynamic = "force-dynamic";

export default async function MembersPage() {
  const supabase = await createClient();
  const adminClient = createAdminClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/auth/login");

  const session = await getAdminSession();

  const { data: organization, error: organizationError } = await adminClient
    .from("organizations")
    .select("*")
    .eq("id", session.organizationId)
    .maybeSingle();

  if (organizationError || !organization)
    throw Error("Cooperative details could not be loaded. Please retry.");

  const owner = await staffOwner();
  const canExport = staffSubscriptionActive(organization) && !!owner;
  // Get all members
  const { data: members, error: membersError } = await adminClient
    .from("members")
    .select("*")
    .eq("organization_id", organization.id)
    .order("created_at", { ascending: false });

  if (membersError) throw Error("Members could not be loaded. Please retry.");

  // Calculate member statistics based on subscription plan
  const planLimits = {
    trial: 10,
    basic_monthly: 100,
    basic_annual: 100,
    standard_monthly: 500,
    standard_annual: 500,
    premium_monthly: null, // Unlimited
    premium_annual: null, // Unlimited
  };

  const totalRegistered = members?.length || 0;
  const activeMembers =
    members?.filter((m) => m.status === "active").length || 0;
  const pendingMembers =
    members?.filter((m) => m.status === "pending").length || 0;
  const suspendedMembers =
    members?.filter((m) => m.status === "suspended").length || 0;
  const inactiveMembers =
    members?.filter((m) => m.status === "inactive").length || 0;
  const membersLeft = inactiveMembers + suspendedMembers;

  const maxMembers =
    planLimits[organization.subscription_plan as keyof typeof planLimits] ||
    null;
  const percentageUsed = maxMembers
    ? Math.round((totalRegistered / maxMembers) * 100)
    : 0;

  const stats = {
    totalRegistered,
    activeMembers,
    pendingMembers,
    suspendedMembers,
    inactiveMembers,
    membersLeft,
    maxMembers,
    percentageUsed,
    subscriptionPlan: organization.subscription_plan as SubscriptionPlan,
  };

  return (
    <div className="min-h-screen bg-background">
      <CooperativeNav
        user={user}
        organization={organization}
        pendingCount={pendingMembers}
      />

      <main className="container mx-auto p-6">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-3xl font-bold text-foreground">Members</h1>
            <p className="text-muted-foreground">
              Manage your cooperative members. Search below by Member ID, name,
              email or phone.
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
            <Link href="/auth/cooperative/members/new">
              <Button>
                <PlusCircle className="mr-2 h-4 w-4" />
                Add Member
              </Button>
            </Link>
          </div>
        </div>

        {/* Member Statistics */}
        <MemberStatistics stats={stats} />

        <Card>
          <CardHeader>
            <CardTitle>All Members</CardTitle>
            <CardDescription>
              View and manage member applications and profiles
            </CardDescription>
          </CardHeader>
          <CardContent>
            <MembersList
              members={(members || []).map(
                (member) => publicMember(member) as Member,
              )}
              organizationId={organization.id}
            />
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
