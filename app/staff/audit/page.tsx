import { redirect } from "next/navigation"
import { getStaffSession } from "@/lib/staff-auth"
import { createAdminClient } from "@/lib/supabase/admin"
import { StaffNav } from "@/components/staff/staff-nav"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { FileCheck, User, Clock, Activity, Download } from "lucide-react"
import { Button } from "@/components/ui/button"

export default async function StaffAuditPage() {
  console.log("[v0] === Audit Page Loading ===")

  const session = await getStaffSession()

  if (!session) {
    console.log("[v0] No session found, redirecting to /staff/login")
    redirect("/staff/login")
  }

  console.log("[v0] Session found:", { email: session.email, role: session.role, orgId: session.organizationId })

  // Only auditors and admins can access this page
  if (session.role !== "auditor" && session.role !== "admin") {
    console.log("[v0] Unauthorized role, redirecting to dashboard")
    redirect("/staff/dashboard")
  }

  const adminClient = createAdminClient()

  // Fetch organization details
  const { data: org } = await adminClient.from("organizations").select("name").eq("id", session.organizationId).single()

  console.log("[v0] Organization:", org?.name)
  console.log("[v0] Fetching audit logs for organization:", session.organizationId)

  // Fetch ALL audit logs (no limit initially to see total count)
  const {
    data: auditLogs,
    error: logsError,
    count,
  } = await adminClient
    .from("staff_activity_logs")
    .select("*", { count: "exact" })
    .eq("organization_id", session.organizationId)
    .order("created_at", { ascending: false })

  console.log("[v0] Audit logs fetched:", auditLogs?.length || 0, "records, Total in DB:", count)

  if (logsError) {
    console.error("[v0] Error fetching audit logs:", logsError)
  }

  // Calculate stats
  const todayLogs =
    auditLogs?.filter((log) => {
      const logDate = new Date(log.created_at).toDateString()
      const today = new Date().toDateString()
      return logDate === today
    }) || []

  const uniqueUsers = new Set(auditLogs?.map((log) => log.staff_name)).size

  const getActionColor = (action: string) => {
    if (action.toLowerCase().includes("approve")) return "bg-emerald-100 text-emerald-700"
    if (action.toLowerCase().includes("reject") || action.toLowerCase().includes("delete"))
      return "bg-red-100 text-red-700"
    if (action.toLowerCase().includes("create") || action.toLowerCase().includes("add"))
      return "bg-blue-100 text-blue-700"
    if (action.toLowerCase().includes("update") || action.toLowerCase().includes("edit"))
      return "bg-amber-100 text-amber-700"
    return "bg-gray-100 text-gray-700"
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <StaffNav
        staffName={session.fullName}
        staffEmail={session.email}
        staffRole={session.role}
        organizationName={org?.name || session.organizationName || "Organization"}
      />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-8">
          <h1 className="text-2xl font-bold text-gray-900">Audit Logs</h1>
          <p className="text-gray-600 mt-1">Review all system activities and staff actions</p>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-gray-600">Total Logs</CardTitle>
              <Activity className="h-5 w-5 text-purple-600" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-gray-900">{count || auditLogs?.length || 0}</div>
              <p className="text-xs text-gray-500 mt-1">All time activities</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-gray-600">Today's Activities</CardTitle>
              <Clock className="h-5 w-5 text-blue-600" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-gray-900">{todayLogs.length}</div>
              <p className="text-xs text-gray-500 mt-1">Actions performed today</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-gray-600">Active Users</CardTitle>
              <User className="h-5 w-5 text-emerald-600" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-gray-900">{uniqueUsers}</div>
              <p className="text-xs text-gray-500 mt-1">Unique staff members</p>
            </CardContent>
          </Card>
        </div>

        {/* Audit Logs Table */}
        <Card>
          <CardHeader>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <FileCheck className="h-5 w-5 text-purple-600" />
                  Activity Log
                </CardTitle>
                <CardDescription>Complete history of all staff actions</CardDescription>
              </div>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm">
                  <Download className="h-4 w-4 mr-2" />
                  Export
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {logsError ? (
              <div className="text-center py-12">
                <Activity className="h-12 w-12 text-red-300 mx-auto mb-4" />
                <p className="text-red-600 font-medium">Error loading audit logs</p>
                <p className="text-sm text-gray-500 mt-1">{logsError.message}</p>
              </div>
            ) : auditLogs && auditLogs.length > 0 ? (
              <div className="space-y-3">
                {auditLogs.map((log) => (
                  <div
                    key={log.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between p-4 bg-white border rounded-lg hover:shadow-sm transition-shadow"
                  >
                    <div className="flex items-start gap-4">
                      <div className="h-10 w-10 rounded-full bg-gray-100 flex items-center justify-center flex-shrink-0">
                        <User className="h-5 w-5 text-gray-600" />
                      </div>
                      <div>
                        <p className="font-medium text-gray-900">{log.action}</p>
                        <p className="text-sm text-gray-600 mt-0.5">
                          by <span className="font-medium">{log.staff_name || "System"}</span>
                          {log.target_name && (
                            <span>
                              {" "}
                              on <span className="font-medium">{log.target_name}</span>
                            </span>
                          )}
                        </p>
                        {log.details && <p className="text-xs text-gray-500 mt-1">{log.details}</p>}
                      </div>
                    </div>
                    <div className="flex items-center gap-3 mt-3 sm:mt-0">
                      <Badge className={getActionColor(log.action)} variant="secondary">
                        {log.action_category || "General"}
                      </Badge>
                      <span className="text-xs text-gray-500 whitespace-nowrap">
                        {new Date(log.created_at).toLocaleDateString("en-NG", {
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
            ) : (
              <div className="text-center py-12">
                <FileCheck className="h-12 w-12 text-gray-300 mx-auto mb-4" />
                <p className="text-gray-500">No audit logs found</p>
                <p className="text-sm text-gray-400 mt-1">Activities will appear here as staff perform actions</p>
              </div>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  )
}
