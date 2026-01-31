import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { CooperativeNav } from "@/components/cooperative/cooperative-nav"
import { CooperativeDashboardContent } from "@/components/cooperative/dashboard-content"
import type { Organization } from "@/lib/types"

export default async function OrgDashboardPage() {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  console.log("[v0] Cooperative page - User:", user?.id)

  if (!user) {
    console.log("[v0] No user found, redirecting to login")
    redirect("/auth/login")
  }

  const { data: orgAdmin, error: orgAdminError } = await supabase
    .from("organization_admins")
    .select("organization_id")
    .eq("user_id", user.id)
    .maybeSingle()

  console.log("[v0] Organization admin check:", orgAdmin, "Error:", orgAdminError)

  let organization: Organization | null = null

  if (orgAdmin?.organization_id) {
    const { data: org, error: orgError } = await supabase
      .from("organizations")
      .select("*")
      .eq("id", orgAdmin.organization_id)
      .single()

    console.log("[v0] Organization fetch:", org?.name, "Error:", orgError)

    if (org) {
      organization = org as Organization
    }
  }

  if (!organization) {
    const { data: coopUser, error: coopUserError } = await supabase
      .from("cooperative_users")
      .select("organization_id")
      .eq("user_id", user.id)
      .eq("role", "admin")
      .maybeSingle()

    console.log("[v0] Cooperative user check:", coopUser, "Error:", coopUserError)

    if (coopUser?.organization_id) {
      const { data: org } = await supabase.from("organizations").select("*").eq("id", coopUser.organization_id).single()

      if (org) {
        organization = org as Organization
      }
    }
  }

  if (!organization) {
    console.log("[v0] No organization found for user:", user.id)
    redirect("/auth/login")
  }

  console.log("[v0] Organization loaded:", organization.name)

  const { count: totalMembers } = await supabase
    .from("members")
    .select("*", { count: "exact", head: true })
    .eq("organization_id", organization.id)

  const { count: activeLoans } = await supabase
    .from("loans")
    .select("*", { count: "exact", head: true })
    .eq("organization_id", organization.id)
    .in("status", ["approved", "disbursed"])

  const { data: totalContributions } = await supabase
    .from("contributions")
    .select("amount")
    .eq("organization_id", organization.id)

  const totalSavings = totalContributions?.reduce((sum, c) => sum + Number(c.amount), 0) || 0

  const { count: pendingApplications } = await supabase
    .from("service_applications")
    .select("*", { count: "exact", head: true })
    .eq("organization_id", organization.id)
    .eq("status", "pending")

  const { count: pendingMembersCount } = await supabase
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
