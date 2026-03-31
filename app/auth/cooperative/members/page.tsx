import { redirect } from "next/navigation"
import { createClient, createAdminClient } from "@/lib/supabase/server"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { CooperativeNav } from "@/components/cooperative/cooperative-nav"
import { MembersList } from "@/components/org/members-list"
import { MemberStatistics } from "@/components/cooperative/member-statistics"
import { PlusCircle } from "lucide-react"
import Link from "next/link"
import type { SubscriptionPlan } from "@/lib/utils/subscription"

export const dynamic = "force-dynamic"

export default async function MembersPage() {
  const supabase = await createClient()
  const adminClient = createAdminClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect("/auth/login")

  const { data: orgAdmin } = await adminClient
    .from("organization_admins")
    .select("organization_id")
    .eq("user_id", user.id)
    .maybeSingle()

  if (!orgAdmin?.organization_id) redirect("/auth/login")

  const { data: organization } = await adminClient
    .from("organizations")
    .select("*")
    .eq("id", orgAdmin.organization_id)
    .maybeSingle()

  if (!organization) redirect("/auth/login")

  // Get all members
  const { data: members } = await adminClient
    .from("members")
    .select("*")
    .eq("organization_id", organization.id)
    .order("created_at", { ascending: false })

  // Calculate member statistics based on subscription plan
  const planLimits = {
    trial: 10,
    basic_monthly: 100,
    basic_annual: 100,
    standard_monthly: 500,
    standard_annual: 500,
    premium_monthly: null, // Unlimited
    premium_annual: null, // Unlimited
  }

  const totalRegistered = members?.length || 0
  const activeMembers = members?.filter((m) => m.status === "active").length || 0
  const pendingMembers = members?.filter((m) => m.status === "pending").length || 0
  const suspendedMembers = members?.filter((m) => m.status === "suspended").length || 0
  const inactiveMembers = members?.filter((m) => m.status === "inactive").length || 0
  const membersLeft = inactiveMembers + suspendedMembers

  const maxMembers = planLimits[organization.subscription_plan as keyof typeof planLimits] || null
  const percentageUsed = maxMembers ? Math.round((totalRegistered / maxMembers) * 100) : 0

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
  }

  return (
    <div className="min-h-screen bg-background">
      <CooperativeNav user={user} organization={organization} pendingCount={pendingMembers} />

      <main className="container mx-auto p-6">
        <div className="mb-8 flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-foreground">Members</h1>
            <p className="text-muted-foreground">Manage your cooperative members</p>
          </div>
          <Link href="/auth/cooperative/members/new">
            <Button>
              <PlusCircle className="mr-2 h-4 w-4" />
              Add Member
            </Button>
          </Link>
        </div>

        {/* Member Statistics */}
        <MemberStatistics stats={stats} />

        <Card>
          <CardHeader>
            <CardTitle>All Members</CardTitle>
            <CardDescription>View and manage member applications and profiles</CardDescription>
          </CardHeader>
          <CardContent>
            <MembersList members={members || []} organizationId={organization.id} />
          </CardContent>
        </Card>
      </main>
    </div>
  )
}
