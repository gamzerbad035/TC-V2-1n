import { redirect } from "next/navigation"
import { createClient, createAdminClient } from "@/lib/supabase/server"
import { OwnerNav } from "@/components/owner/owner-nav"
import { ReportsDashboard } from "@/components/owner/reports-dashboard"

export const dynamic = "force-dynamic"

export default async function ReportsPage() {
  const supabase = await createClient()
  const adminClient = createAdminClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect("/auth/login")

  const { data: superAdmin } = await adminClient.from("super_admins").select("*").eq("user_id", user.id).maybeSingle()
  if (!superAdmin) redirect("/auth/login")

  const { data: organizations } = await adminClient.from("organizations").select("*")
  const { data: members } = await adminClient.from("members").select("id, status, created_at, organization_id")
  const { data: loans } = await adminClient
    .from("loans")
    .select("id, amount, status, interest_rate, created_at, organization_id")

  const { count: pendingCount } = await adminClient
    .from("organizations")
    .select("*", { count: "exact", head: true })
    .eq("status", "pending")

  return (
    <div className="min-h-screen bg-background">
      <OwnerNav user={user} pendingCount={pendingCount || 0} />

      <main className="container mx-auto p-6">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-foreground">Reports & Analytics</h1>
          <p className="text-muted-foreground">Platform-wide statistics and insights</p>
        </div>

        <ReportsDashboard
          organizations={organizations || []}
          members={members || []}
          loans={loans || []}
          transactions={[]}
        />
      </main>
    </div>
  )
}
