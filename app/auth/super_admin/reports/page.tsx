import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { OwnerNav } from "@/components/owner/owner-nav"
import { ReportsDashboard } from "@/components/owner/reports-dashboard"

export default async function ReportsPage() {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect("/auth/login")

  const { data: superAdmin } = await supabase.from("super_admins").select("*").eq("user_id", user.id).single()
  if (!superAdmin) redirect("/auth/login")

  // Get statistics
  const { data: organizations } = await supabase.from("organizations").select("*")
  const { data: members } = await supabase.from("members").select("id, status, created_at, organization_id")
  const { data: loans } = await supabase
    .from("loans")
    .select("id, amount, status, interest_rate, created_at, organization_id")
  const { data: transactions } = await supabase
    .from("transactions")
    .select("id, amount, transaction_type, status, created_at")

  const { count: pendingCount } = await supabase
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
          transactions={transactions || []}
        />
      </main>
    </div>
  )
}
