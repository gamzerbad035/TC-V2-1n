import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { DashboardHeader } from "@/components/shared/dashboard-header"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Users, Building2, TrendingUp, Activity } from "lucide-react"

export default async function CoopEasyAdminDashboard() {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect("/auth/login")
  }

  const { data: admin } = await supabase.from("coopeasy_admins").select("*").eq("user_id", user.id).single()

  if (!admin || admin.role !== "manager") {
    redirect("/coopeasy/staff/dashboard")
  }

  // Fetch platform statistics
  const { count: totalCoops } = await supabase.from("organizations").select("*", { count: "exact", head: true })

  const { count: activeCoops } = await supabase
    .from("organizations")
    .select("*", { count: "exact", head: true })
    .eq("status", "active")

  const { count: totalMembers } = await supabase.from("members").select("*", { count: "exact", head: true })

  const { count: pendingApprovals } = await supabase
    .from("organizations")
    .select("*", { count: "exact", head: true })
    .eq("status", "pending")

  return (
    <div className="min-h-screen flex flex-col">
      <DashboardHeader
        userName={admin.full_name}
        userEmail={admin.email}
        role={admin.role}
        dashboardType="COOPEASY Admin Dashboard"
      />

      <main className="flex-1 p-6 space-y-6">
        <div>
          <h2 className="text-3xl font-bold tracking-tight">Platform Overview</h2>
          <p className="text-muted-foreground">Manage and monitor the entire COOPEASY platform</p>
        </div>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total Cooperatives</CardTitle>
              <Building2 className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{totalCoops || 0}</div>
              <p className="text-xs text-muted-foreground">{activeCoops || 0} active</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total Members</CardTitle>
              <Users className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{totalMembers || 0}</div>
              <p className="text-xs text-muted-foreground">Across all cooperatives</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Pending Approvals</CardTitle>
              <Activity className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{pendingApprovals || 0}</div>
              <p className="text-xs text-muted-foreground">Require attention</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Growth Rate</CardTitle>
              <TrendingUp className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">+12.5%</div>
              <p className="text-xs text-muted-foreground">This month</p>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Quick Actions</CardTitle>
            <CardDescription>Access key administrative functions</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            <a
              href="/coopeasy/admin/approvals"
              className="block p-4 border rounded-lg hover:bg-accent transition-colors"
            >
              <h3 className="font-semibold">Review Approvals</h3>
              <p className="text-sm text-muted-foreground">Approve or reject cooperative registrations</p>
            </a>
            <a
              href="/coopeasy/admin/organizations"
              className="block p-4 border rounded-lg hover:bg-accent transition-colors"
            >
              <h3 className="font-semibold">Manage Cooperatives</h3>
              <p className="text-sm text-muted-foreground">View and manage all cooperatives</p>
            </a>
            <a href="/coopeasy/admin/staff" className="block p-4 border rounded-lg hover:bg-accent transition-colors">
              <h3 className="font-semibold">Staff Management</h3>
              <p className="text-sm text-muted-foreground">Manage COOPEASY staff members</p>
            </a>
          </CardContent>
        </Card>
      </main>
    </div>
  )
}
