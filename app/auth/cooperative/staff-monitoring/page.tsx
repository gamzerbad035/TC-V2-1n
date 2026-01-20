import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { OrgNav } from "@/components/org/org-nav"
import { StaffMonitoringDashboard } from "@/components/cooperative/staff-monitoring-dashboard"

export default async function StaffMonitoringPage() {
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

  // Get all staff
  const { data: staff } = await supabase
    .from("cooperative_users")
    .select("*")
    .eq("organization_id", organization.id)
    .order("created_at", { ascending: false })

  // Get activity logs
  const { data: activityLogs } = await supabase
    .from("staff_activity_logs")
    .select("*")
    .eq("organization_id", organization.id)
    .order("created_at", { ascending: false })
    .limit(100)

  return (
    <div className="min-h-screen bg-background">
      <OrgNav user={user} organization={organization} />

      <main className="container mx-auto p-6">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-foreground">Staff Monitoring</h1>
          <p className="text-muted-foreground">Track staff activity, login times, and performance</p>
        </div>

        <StaffMonitoringDashboard staff={staff || []} activityLogs={activityLogs || []} />
      </main>
    </div>
  )
}
