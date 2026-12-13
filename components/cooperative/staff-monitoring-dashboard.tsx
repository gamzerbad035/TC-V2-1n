"use client"

import { displayRole } from "@/lib/display-role";
import { useState } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Clock, Search, UserCheck, Activity, CheckCircle, XCircle, TrendingUp } from "lucide-react"
import { formatDistanceToNow } from "date-fns"

interface StaffMonitoringDashboardProps {
  staff: any[]
  activityLogs: any[]
}

export function StaffMonitoringDashboard({ staff, activityLogs }: StaffMonitoringDashboardProps) {
  const [searchQuery, setSearchQuery] = useState("")
  const [selectedRole, setSelectedRole] = useState<string>("all")
  const [selectedCategory, setSelectedCategory] = useState<string>("all")
  const [selectedAction, setSelectedAction] = useState<string>("all")

  const filteredStaff = staff.filter((s) => {
    const matchesSearch =
      s.full_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.email.toLowerCase().includes(searchQuery.toLowerCase())
    const matchesRole = selectedRole === "all" || s.role === selectedRole
    return matchesSearch && matchesRole
  })

  const filteredLogs = activityLogs.filter((log) => {
    const matchesCategory = selectedCategory === "all" || log.action_category === selectedCategory
    const matchesAction = selectedAction === "all" || log.action.toLowerCase().includes(selectedAction.toLowerCase())
    return matchesCategory && matchesAction
  })

  // Calculate stats
  const activeStaff = staff.filter((s) => s.status === "active").length
  const totalLogins = staff.reduce((sum, s) => sum + (s.login_count || 0), 0)
  const loanApprovals = activityLogs.filter((log) => log.action.toLowerCase().includes("approved loan")).length
  const loanRejections = activityLogs.filter((log) => log.action.toLowerCase().includes("rejected loan")).length

  // Get recent loan decisions
  const loanDecisions = activityLogs
    .filter(
      (log) =>
        log.action_category === "loan_management" &&
        (log.action.includes("Approved") || log.action.includes("Rejected")),
    )
    .slice(0, 10)

  return (
    <div className="space-y-6">
      {/* Stats Cards */}
      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Active Staff</CardTitle>
            <UserCheck className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{activeStaff}</div>
            <p className="text-xs text-muted-foreground">of {staff.length} total</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Total Logins</CardTitle>
            <Clock className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalLogins}</div>
            <p className="text-xs text-muted-foreground">All time</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Loan Approvals</CardTitle>
            <CheckCircle className="h-4 w-4 text-green-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">{loanApprovals}</div>
            <p className="text-xs text-muted-foreground">{loanRejections} rejected</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Total Activities</CardTitle>
            <Activity className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{activityLogs.length}</div>
            <p className="text-xs text-muted-foreground">Logged actions</p>
          </CardContent>
        </Card>
      </div>

      {loanDecisions.length > 0 && (
        <Card className="border-blue-200 bg-blue-50/30">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <TrendingUp className="h-5 w-5" />
              Recent Loan Decisions
            </CardTitle>
            <CardDescription>Latest loan approvals and rejections by staff</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {loanDecisions.map((log) => (
                <div key={log.id} className="flex items-start justify-between rounded-lg border bg-white p-3">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      {log.action.includes("Approved") ? (
                        <CheckCircle className="h-4 w-4 text-green-600" />
                      ) : (
                        <XCircle className="h-4 w-4 text-red-600" />
                      )}
                      <span className="text-sm font-semibold">{log.staff_name}</span>
                      <span className="text-xs text-muted-foreground">({displayRole(log.staff_role)})</span>
                    </div>
                    <p className="text-sm text-foreground font-medium">{log.action}</p>
                    {log.details?.loan_code && (
                      <span className="inline-block mt-1 text-xs font-semibold bg-blue-100 text-blue-700 px-2 py-0.5 rounded">
                        {log.details.loan_code}
                      </span>
                    )}
                    {log.target_name && <p className="text-xs text-muted-foreground mt-1">{log.target_name}</p>}
                    {log.details?.rejection_reason && (
                      <p className="text-xs text-red-600 mt-1">Reason: {log.details.rejection_reason}</p>
                    )}
                  </div>
                  <div className="text-right ml-4">
                    <p className="text-xs text-muted-foreground whitespace-nowrap">
                      {formatDistanceToNow(new Date(log.created_at), { addSuffix: true })}
                    </p>
                    <p className="text-xs text-muted-foreground">{new Date(log.created_at).toLocaleString()}</p>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Staff Table */}
      <Card>
        <CardHeader>
          <CardTitle>Staff Members</CardTitle>
          <CardDescription>Monitor staff login activity and status</CardDescription>
          <div className="mt-4 flex gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search staff..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-8"
              />
            </div>
            <Select value={selectedRole} onValueChange={setSelectedRole}>
              <SelectTrigger className="w-[180px]">
                <SelectValue placeholder="Filter by role" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Roles</SelectItem>
                <SelectItem value="admin">Admin</SelectItem>
                <SelectItem value="loan_officer">Loan Officer</SelectItem>
                <SelectItem value="auditor">Auditor</SelectItem>
                <SelectItem value="accountant">Accountant</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Last Login</TableHead>
                <TableHead>Login Count</TableHead>
                <TableHead>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredStaff.map((member) => (
                <TableRow key={member.id}>
                  <TableCell>
                    <div>
                      <p className="font-medium">{member.full_name}</p>
                      <p className="text-xs text-muted-foreground">{member.email}</p>
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className="capitalize">
                      {displayRole(member.role).replace("_", " ")}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        member.status === "active"
                          ? "default"
                          : member.status === "suspended"
                            ? "destructive"
                            : "secondary"
                      }
                    >
                      {member.status}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    {member.last_login ? (
                      <div className="text-sm">
                        <p>{new Date(member.last_login).toLocaleDateString()}</p>
                        <p className="text-xs text-muted-foreground">
                          {new Date(member.last_login).toLocaleTimeString()}
                        </p>
                      </div>
                    ) : (
                      <span className="text-sm text-muted-foreground">Never</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <span className="font-mono text-sm">{member.login_count || 0}</span>
                  </TableCell>
                  <TableCell>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        // Filter logs to show only this staff member's activities
                        const staffLogs = activityLogs.filter((log) => log.staff_email === member.email)
                        console.log("Staff activities:", staffLogs)
                      }}
                    >
                      View Activity
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Activity Logs */}
      <Card>
        <CardHeader>
          <CardTitle>Activity Log</CardTitle>
          <CardDescription>Recent staff actions and system events</CardDescription>
          <div className="mt-4 flex gap-4">
            <Select value={selectedCategory} onValueChange={setSelectedCategory}>
              <SelectTrigger className="w-[200px]">
                <SelectValue placeholder="Filter by category" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Categories</SelectItem>
                <SelectItem value="authentication">Authentication</SelectItem>
                <SelectItem value="loan_management">Loan Management</SelectItem>
                <SelectItem value="member_management">Member Management</SelectItem>
                <SelectItem value="settings">Settings</SelectItem>
                <SelectItem value="staff_management">Staff Management</SelectItem>
              </SelectContent>
            </Select>
            <Select value={selectedAction} onValueChange={setSelectedAction}>
              <SelectTrigger className="w-[200px]">
                <SelectValue placeholder="Filter by action" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Actions</SelectItem>
                <SelectItem value="approved">Loan Approvals</SelectItem>
                <SelectItem value="rejected">Loan Rejections</SelectItem>
                <SelectItem value="login">Login Activity</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent>
          <div className="space-y-2 max-h-[500px] overflow-y-auto">
            {filteredLogs.map((log) => (
              <div key={log.id} className="flex items-start justify-between rounded-lg border p-3 hover:bg-muted/50">
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="text-xs">
                      {log.action_category.replace("_", " ")}
                    </Badge>
                    <span className="text-sm font-medium">{log.staff_name}</span>
                    <span className="text-xs text-muted-foreground">({displayRole(log.staff_role)})</span>
                  </div>
                  <p className="mt-1 text-sm text-foreground">{log.action}</p>
                  {log.details?.loan_code && (
                    <span className="inline-block mt-1 text-xs font-semibold bg-blue-100 text-blue-700 px-2 py-0.5 rounded">
                      Code: {log.details.loan_code}
                    </span>
                  )}
                  {log.target_name && (
                    <p className="text-xs text-muted-foreground">
                      Target: {log.target_name} ({log.target_type})
                    </p>
                  )}
                  {log.details && Object.keys(log.details).length > 0 && (
                    <div className="mt-1 text-xs text-muted-foreground">
                      {log.details.member_name && <p>Member: {log.details.member_name}</p>}
                      {log.details.loan_amount && <p>Amount: ₦{Number(log.details.loan_amount).toLocaleString()}</p>}
                      {log.details.rejection_reason && (
                        <p className="text-red-600">Reason: {log.details.rejection_reason}</p>
                      )}
                    </div>
                  )}
                </div>
                <div className="text-right">
                  <p className="text-xs text-muted-foreground">
                    {formatDistanceToNow(new Date(log.created_at), { addSuffix: true })}
                  </p>
                  <p className="text-xs text-muted-foreground">{new Date(log.created_at).toLocaleTimeString()}</p>
                </div>
              </div>
            ))}
            {filteredLogs.length === 0 && (
              <p className="py-8 text-center text-sm text-muted-foreground">No activity logs found</p>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
