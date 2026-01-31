import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { CooperativeNav } from "@/components/cooperative/cooperative-nav"
import { CooperativeReports } from "@/components/cooperative/cooperative-reports"

export default async function CooperativeReportsPage() {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect("/auth/login")

  const { data: orgAdmin } = await supabase
    .from("organization_admins")
    .select("organization_id")
    .eq("user_id", user.id)
    .single()

  if (!orgAdmin) redirect("/auth/login")

  const { data: organization } = await supabase
    .from("organizations")
    .select("*")
    .eq("id", orgAdmin.organization_id)
    .single()

  if (!organization) redirect("/auth/login")

  // Fetch all necessary data
  const { data: members } = await supabase.from("members").select("*").eq("organization_id", organization.id)

  const { data: loans } = await supabase.from("loans").select("*").eq("organization_id", organization.id)

  const { data: transactions } = await supabase.from("transactions").select("*").eq("organization_id", organization.id)

  // Fetch audit logs for activity tracking
  const { data: systemLogs } = await supabase
    .from("system_activity_logs")
    .select("*")
    .eq("organization_id", organization.id)
    .order("created_at", { ascending: false })
    .limit(100)

  const { data: staffLogs } = await supabase
    .from("staff_activity_logs")
    .select("*")
    .eq("organization_id", organization.id)
    .order("created_at", { ascending: false })
    .limit(100)

  // Combine audit logs
  const auditLogs = [
    ...(systemLogs || []).map((log) => ({ ...log, source: "system" })),
    ...(staffLogs || []).map((log) => ({ ...log, source: "staff" })),
  ].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())

  // Get pending members count
  const { count: pendingMembers } = await supabase
    .from("members")
    .select("*", { count: "exact", head: true })
    .eq("organization_id", organization.id)
    .eq("status", "pending")

  return (
    <div className="min-h-screen bg-background">
      <CooperativeNav user={user} organization={organization} pendingCount={pendingMembers || 0} />

      <main className="container mx-auto p-6">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-foreground">Reports & Analytics</h1>
          <p className="text-muted-foreground">Financial reports and member statistics for {organization.name}</p>
        </div>

        <CooperativeReports
          organization={organization}
          members={members || []}
          loans={loans || []}
          transactions={transactions || []}
          auditLogs={auditLogs}
        />
      </main>
    </div>
  )
}
