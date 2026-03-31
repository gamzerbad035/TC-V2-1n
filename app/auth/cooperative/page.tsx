import { redirect } from "next/navigation"
import { createClient, createAdminClient } from "@/lib/supabase/server"
import { CooperativeNav } from "@/components/cooperative/cooperative-nav"
import { CooperativeDashboardContent } from "@/components/cooperative/dashboard-content"
import type { Organization } from "@/lib/types"

export const dynamic = "force-dynamic"

export default async function OrgDashboardPage() {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect("/auth/login")
  }

  // Use admin client to bypass RLS for auth check (user is already authenticated)
  const adminClient = createAdminClient()

  const { data: orgAdmin } = await adminClient
    .from("organization_admins")
    .select("organization_id")
    .eq("user_id", user.id)
    .maybeSingle()

  let organization: Organization | null = null

  if (orgAdmin?.organization_id) {
    const { data: org } = await adminClient
      .from("organizations")
      .select("*")
      .eq("id", orgAdmin.organization_id)
      .maybeSingle()

    if (org) {
      organization = org as Organization
    }
  }

  if (!organization) {
    const { data: coopUser } = await adminClient
      .from("cooperative_users")
      .select("organization_id")
      .eq("user_id", user.id)
      .eq("role", "admin")
      .maybeSingle()

    if (coopUser?.organization_id) {
      const { data: org } = await adminClient
        .from("organizations")
        .select("*")
        .eq("id", coopUser.organization_id)
        .maybeSingle()

      if (org) {
        organization = org as Organization
      }
    }
  }

  if (!organization) {
    redirect("/auth/login")
  }

  const { count: totalMembers } = await adminClient
    .from("members")
    .select("*", { count: "exact", head: true })
    .eq("organization_id", organization.id)

  const { count: activeLoans } = await adminClient
    .from("loans")
    .select("*", { count: "exact", head: true })
    .eq("organization_id", organization.id)
    .in("status", ["approved", "disbursed"])

  const { data: totalContributions } = await adminClient
    .from("contributions")
    .select("amount")
    .eq("organization_id", organization.id)

  const totalSavings = totalContributions?.reduce((sum, c) => sum + Number(c.amount), 0) || 0

  const { count: pendingApplications } = await adminClient
    .from("service_applications")
    .select("*", { count: "exact", head: true })
    .eq("organization_id", organization.id)
    .eq("status", "pending")

  const { count: pendingMembersCount } = await adminClient
    .from("members")
    .select("*", { count: "exact", head: true })
    .eq("organization_id", organization.id)
    .eq("status", "pending")

  return (
    <div className="min-h-screen bg-background">
      <CooperativeNav user={user} organization={organization} pendingCount={pendingMembersCount || 0} />
      <CooperativeDashboardContent
        organization={organization}
        stats={{
          totalMembers: totalMembers || 0,
          activeLoans: activeLoans || 0,
          totalSavings,
          pendingApplications: pendingApplications || 0,
        }}
      />
    </div>
  )
}
