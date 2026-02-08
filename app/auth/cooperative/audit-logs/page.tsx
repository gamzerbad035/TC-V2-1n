import { redirect } from "next/navigation"
import { getAdminSession } from "@/lib/admin-auth"
import { createAdminClient } from "@/lib/supabase/admin"
import { CooperativeNav } from "@/components/cooperative/cooperative-nav"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { FileCheck, Activity, Clock, User, Download, Filter, Lock } from "lucide-react"
import { Button } from "@/components/ui/button"
import Link from "next/link"
import { getSubscriptionLimits } from "@/lib/utils/subscription-access"
import { SUBSCRIPTION_PLANS } from "@/lib/utils/subscription"

export default async function CooperativeAuditLogsPage() {
  try {
    const session = await getAdminSession()

    if (!session) {
      redirect("/auth/login")
    }

    const supabase = createAdminClient()

    // Fetch organization details including subscription info
    const { data: org, error: orgError } = await supabase
      .from("organizations")
      .select("*")
      .eq("id", session.organizationId)
      .single()

    if (orgError || !org) {
      console.error("[v0] Error fetching organization:", orgError)
      return (
        <div className="flex min-h-screen items-center justify-center">
          <p className="text-destructive">Organization not found</p>
        </div>
      )
    }

    const organizationName = org.name

    // Check subscription access for audit logs
    const limits = getSubscriptionLimits(org.subscription_plan || "trial")
    
    if (!limits.hasAuditTrail) {
      const planName = SUBSCRIPTION_PLANS[org.subscription_plan as keyof typeof SUBSCRIPTION_PLANS]?.name || "Current Plan"
      
      return (
        <div className="min-h-screen bg-muted/50">
          <CooperativeNav organizationName={organizationName} />
          <main className="mx-auto max-w-2xl px-4 py-8 sm:px-6 lg:px-8">
            <Card className="border-amber-200 bg-amber-50">
              <CardHeader className="text-center">
                <div className="flex justify-center mb-4">
                  <div className="rounded-full bg-amber-100 p-4">
                    <Lock className="h-12 w-12 text-amber-600" />
                  </div>
                </div>
                <CardTitle className="text-2xl text-amber-800">Audit Logs Not Available</CardTitle>
                <CardDescription className="text-amber-700">
                  Audit trail and activity logs are only available on Standard and Premium plans.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="rounded-lg border bg-white p-4 space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Current Plan:</span>
                    <span className="font-semibold">{planName}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Audit Logs:</span>
                    <span className="font-medium text-red-600">Not Available</span>
                  </div>
                </div>

                <div className="rounded-lg border-2 border-green-200 bg-green-50 p-4">
                  <h4 className="font-semibold text-green-800 mb-2">Upgrade to Unlock Audit Logs</h4>
                  <ul className="list-disc list-inside text-sm text-green-700 space-y-1">
                    <li>Complete activity tracking for all users</li>
                    <li>View detailed action history</li>
                    <li>Monitor system changes and updates</li>
                    <li>Ensure compliance and accountability</li>
                    <li>Export audit logs for records</li>
                  </ul>
                </div>

                <div className="flex gap-3">
                  <Link href="/auth/cooperative/subscription" className="flex-1">
                    <Button className="w-full">Upgrade Plan</Button>
                  </Link>
                  <Link href="/auth/cooperative" className="flex-1">
                    <Button variant="outline" className="w-full">Back to Dashboard</Button>
                  </Link>
                </div>
              </CardContent>
            </Card>
          </main>
        </div>
      )
    }

    // Fetch system activity logs - all member and admin actions
    const { data: auditLogs, count, error: auditError } = await supabase
      .from("system_activity_logs")
      .select("*", { count: "exact" })
      .eq("organization_id", session.organizationId)
      .order("created_at", { ascending: false })
      .limit(100)

    if (auditError) {
      console.error("[v0] Error fetching audit logs:", auditError)
    }

    // Fetch staff activity logs
    const { data: staffLogs, error: staffError } = await supabase
      .from("staff_activity_logs")
      .select("*")
      .eq("organization_id", session.organizationId)
      .order("created_at", { ascending: false })
      .limit(100)

    if (staffError) {
      console.error("[v0] Error fetching staff logs:", staffError)
    }

  // Combine both logs
  const allLogs = [
    ...(auditLogs || []).map((log) => ({ ...log, source: "system" })),
    ...(staffLogs || []).map((log) => ({ ...log, source: "staff" })),
  ].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())

  // Calculate stats
  const todayLogs = allLogs.filter((log) => {
    const logDate = new Date(log.created_at).toDateString()
    const today = new Date().toDateString()
    return logDate === today
  })

    const uniqueActors = new Set(
      allLogs
        .map((log) => (log.source === "staff" ? log.staff_name : log.actor_name || log.user_id))
        .filter(Boolean),
    ).size

    const getActionColor = (action: string | null | undefined) => {
      if (!action) return "bg-gray-100 text-gray-700 border-gray-200"
      const actionLower = action.toLowerCase()
      if (actionLower.includes("approve") || actionLower.includes("success"))
        return "bg-emerald-100 text-emerald-700 border-emerald-200"
      if (actionLower.includes("reject") || actionLower.includes("delete") || actionLower.includes("fail"))
        return "bg-red-100 text-red-700 border-red-200"
      if (actionLower.includes("create") || actionLower.includes("add"))
        return "bg-blue-100 text-blue-700 border-blue-200"
      if (actionLower.includes("update") || actionLower.includes("edit"))
        return "bg-amber-100 text-amber-700 border-amber-200"
      if (actionLower.includes("login")) return "bg-purple-100 text-purple-700 border-purple-200"
      return "bg-gray-100 text-gray-700 border-gray-200"
    }

    return (
    <div className="min-h-screen bg-muted/50">
      <CooperativeNav organizationName={organizationName} />

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="mb-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h1 className="text-3xl font-bold text-foreground">Audit Logs</h1>
              <p className="mt-1 text-muted-foreground">
                Complete system activity tracking for accountability and compliance
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="outline" asChild>
                <Link href="/auth/cooperative/reports">
                  <FileCheck className="mr-2 h-4 w-4" />
                  View Reports
                </Link>
              </Button>
              <Button variant="outline">
                <Download className="mr-2 h-4 w-4" />
                Export
              </Button>
            </div>
          </div>
        </div>

        {/* Stats Cards */}
        <div className="mb-8 grid gap-6 md:grid-cols-3">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Total Activities</CardTitle>
              <Activity className="h-5 w-5 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold">{count || allLogs.length}</div>
              <p className="mt-1 text-xs text-muted-foreground">All time system activities</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Today's Activities</CardTitle>
              <Clock className="h-5 w-5 text-blue-600" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold">{todayLogs.length}</div>
              <p className="mt-1 text-xs text-muted-foreground">Actions performed today</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Active Users</CardTitle>
              <User className="h-5 w-5 text-emerald-600" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold">{uniqueActors}</div>
              <p className="mt-1 text-xs text-muted-foreground">Unique users with activity</p>
            </CardContent>
          </Card>
        </div>

        {/* Activity Log */}
        <Card>
          <CardHeader>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <FileCheck className="h-5 w-5 text-primary" />
                  System Activity Log
                </CardTitle>
                <CardDescription>Complete history of all user and admin actions across the system</CardDescription>
              </div>
              <Button variant="outline" size="sm">
                <Filter className="mr-2 h-4 w-4" />
                Filter
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {allLogs.length === 0 ? (
              <div className="py-12 text-center">
                <Activity className="mx-auto mb-4 h-12 w-12 text-muted-foreground/50" />
                <p className="text-muted-foreground">No activity logs found</p>
                <p className="mt-1 text-sm text-muted-foreground">System activities will appear here</p>
              </div>
            ) : (
              <div className="space-y-3">
                {allLogs.map((log) => (
                  <div
                    key={`${log.source}-${log.id}`}
                    className="flex flex-col gap-4 rounded-lg border bg-card p-4 transition-shadow hover:shadow-sm sm:flex-row sm:items-start sm:justify-between"
                  >
                    <div className="flex flex-1 items-start gap-4">
                      <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-muted">
                        <User className="h-5 w-5 text-muted-foreground" />
                      </div>
                      <div className="flex-1 space-y-1">
                        <p className="font-medium text-foreground">
                          {log.action || log.action_description || "System Action"}
                        </p>
                        <p className="text-sm text-muted-foreground">
                          by{" "}
                          <span className="font-medium">
                            {log.source === "staff"
                              ? log.staff_name || "Staff Member"
                              : log.actor_name || log.member_name || "System"}
                          </span>
                          {log.target_name && (
                            <span>
                              {" "}
                              on <span className="font-medium">{log.target_name}</span>
                            </span>
                          )}
                        </p>
                        {(log.details || log.description) && (
                          <p className="text-xs text-muted-foreground">{log.details || log.description}</p>
                        )}
                        {log.ip_address && <p className="text-xs text-muted-foreground">IP: {log.ip_address}</p>}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <Badge variant="outline" className={getActionColor(log.action || log.action_description)}>
                        {log.action_category || log.action_type || log.source}
                      </Badge>
                      <span className="whitespace-nowrap text-xs text-muted-foreground">
                        {new Date(log.created_at).toLocaleDateString("en-GB", {
                          month: "short",
                          day: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
    )
  } catch (error) {
    console.error("[v0] Error in audit logs page:", error)
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-destructive">Error Loading Activity Logs</h1>
          <p className="mt-2 text-muted-foreground">
            {error instanceof Error ? error.message : "An unexpected error occurred"}
          </p>
          <Button asChild className="mt-4">
            <Link href="/auth/cooperative/dashboard">Return to Dashboard</Link>
          </Button>
        </div>
      </div>
    )
  }
}
