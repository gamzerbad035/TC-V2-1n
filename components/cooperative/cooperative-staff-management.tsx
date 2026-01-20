"use client"

import { useState } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { toast } from "sonner"
import {
  Plus,
  MoreHorizontal,
  UserCheck,
  UserX,
  Shield,
  FileSearch,
  Briefcase,
  Copy,
  LinkIcon,
  ExternalLink,
  CheckCircle,
  AlertCircle,
} from "lucide-react"

interface StaffMember {
  id: string
  user_id: string | null
  member_id: string | null
  full_name: string
  email: string
  phone: string | null
  role: "admin" | "loan_officer" | "auditor"
  status: "active" | "suspended" | "inactive"
  created_at: string
  last_login?: string
  login_count?: number
}

interface Member {
  id: string
  full_name: string
  email: string
  member_id: string
}

interface Props {
  staff: StaffMember[]
  members: Member[]
  organizationId: string
  organizationSlug: string
  cooperativeId: string
  currentUserId: string
}

const roleLabels = {
  admin: { label: "Admin", icon: Shield, color: "bg-red-100 text-red-700", description: "Full access to all features" },
  loan_officer: {
    label: "Loan Officer",
    icon: Briefcase,
    color: "bg-blue-100 text-blue-700",
    description: "Manage loan applications",
  },
  auditor: {
    label: "Auditor",
    icon: FileSearch,
    color: "bg-purple-100 text-purple-700",
    description: "View-only access to records",
  },
}

export function CooperativeStaffManagement({
  staff: initialStaff,
  members,
  organizationId,
  organizationSlug,
  cooperativeId,
  currentUserId,
}: Props) {
  const [staff, setStaff] = useState(initialStaff)
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [copiedText, setCopiedText] = useState<string | null>(null)
  const [formData, setFormData] = useState({
    full_name: "",
    email: "",
    phone: "",
    role: "loan_officer" as "admin" | "loan_officer" | "auditor",
    member_id: "",
    password: "",
  })

  const siteUrl = typeof window !== "undefined" ? window.location.origin : "https://www.trustcoopapp.com"
  const staffLoginUrl = `${siteUrl}/staff/login`

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text)
    setCopiedText(text)
    setTimeout(() => setCopiedText(null), 2000)
    toast.success(`${label} copied to clipboard`)
  }

  const handleAddStaff = async () => {
    if (!formData.full_name || !formData.email || !formData.role) {
      toast.error("Please fill all required fields")
      return
    }

    if (!formData.member_id && !formData.password) {
      toast.error("Password is required for new staff accounts")
      return
    }

    if (formData.password && formData.password.length < 6) {
      toast.error("Password must be at least 6 characters")
      return
    }

    setIsLoading(true)
    try {
      const response = await fetch("/api/cooperative/staff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...formData, organization_id: organizationId }),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || "Failed to add staff")
      }

      setStaff([data.staff, ...staff])
      setIsAddDialogOpen(false)
      setFormData({ full_name: "", email: "", phone: "", role: "loan_officer", member_id: "", password: "" })
      toast.success("Staff member added successfully")
    } catch (error: any) {
      toast.error(error.message)
    } finally {
      setIsLoading(false)
    }
  }

  const handleStatusChange = async (staffId: string, newStatus: "active" | "suspended") => {
    try {
      const response = await fetch(`/api/cooperative/staff/${staffId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      })

      if (!response.ok) throw new Error("Failed to update status")

      setStaff(staff.map((s) => (s.id === staffId ? { ...s, status: newStatus } : s)))
      toast.success(`Staff ${newStatus === "active" ? "activated" : "suspended"}`)
    } catch (error) {
      toast.error("Failed to update staff status")
    }
  }

  const handleSelectMember = (memberId: string) => {
    const member = members.find((m) => m.id === memberId)
    if (member) {
      setFormData({
        ...formData,
        member_id: memberId,
        full_name: member.full_name,
        email: member.email,
        password: "",
      })
    }
  }

  return (
    <div className="space-y-6">
      {/* Cooperative ID and Login URL Card */}
      <Card className="border-blue-200 bg-gradient-to-br from-blue-50 to-indigo-50">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <LinkIcon className="h-5 w-5 text-blue-600" />
            Staff Login Information
          </CardTitle>
          <CardDescription>
            Share this information with your staff members so they can access their dashboards
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Cooperative ID */}
          <div className="rounded-lg border-2 border-blue-200 bg-white p-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-sm font-medium text-muted-foreground mb-1">Your Cooperative ID</div>
                <div className="text-2xl font-bold font-mono text-blue-600">{cooperativeId}</div>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => copyToClipboard(cooperativeId, "Cooperative ID")}
                className="shrink-0"
              >
                {copiedText === cooperativeId ? (
                  <>
                    <CheckCircle className="mr-1 h-4 w-4 text-green-500" /> Copied
                  </>
                ) : (
                  <>
                    <Copy className="mr-1 h-4 w-4" /> Copy ID
                  </>
                )}
              </Button>
            </div>
          </div>

          {/* Staff Login URL */}
          <div className="rounded-lg border bg-white p-4">
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium text-muted-foreground mb-1">Staff Login URL</div>
                <code className="text-sm text-blue-600 break-all">{staffLoginUrl}</code>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Button variant="outline" size="sm" onClick={() => copyToClipboard(staffLoginUrl, "Login URL")}>
                  {copiedText === staffLoginUrl ? (
                    <>
                      <CheckCircle className="mr-1 h-4 w-4 text-green-500" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="mr-1 h-4 w-4" /> Copy
                    </>
                  )}
                </Button>
                <Button variant="ghost" size="icon" onClick={() => window.open(staffLoginUrl, "_blank")}>
                  <ExternalLink className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </div>

          {/* Instructions */}
          <div className="rounded-lg bg-amber-50 border border-amber-200 p-4">
            <div className="flex gap-3">
              <AlertCircle className="h-5 w-5 text-amber-600 mt-0.5 shrink-0" />
              <div className="text-sm text-amber-800">
                <strong className="block mb-1">How staff login works:</strong>
                <ol className="list-decimal list-inside space-y-1">
                  <li>
                    Share the <strong>Staff Login URL</strong> with your staff
                  </li>
                  <li>
                    Staff enter the <strong>Cooperative ID: {cooperativeId}</strong>
                  </li>
                  <li>
                    Staff enter their <strong>email</strong> and <strong>password</strong>
                  </li>
                  <li>System automatically redirects them to their role-specific dashboard</li>
                </ol>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Role Cards */}
      <div className="grid gap-4 md:grid-cols-3">
        {(Object.keys(roleLabels) as Array<keyof typeof roleLabels>).map((role) => {
          const info = roleLabels[role]
          const Icon = info.icon
          const count = staff.filter((s) => s.role === role && s.status === "active").length
          return (
            <Card key={role}>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                  <Icon className="h-4 w-4" />
                  {info.label}s
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{count}</div>
                <p className="text-xs text-muted-foreground">{info.description}</p>
              </CardContent>
            </Card>
          )
        })}
      </div>

      {/* Staff List */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Cooperative Staff</CardTitle>
              <CardDescription>Staff members with access to your cooperative</CardDescription>
            </div>
            <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
              <DialogTrigger asChild>
                <Button>
                  <Plus className="mr-2 h-4 w-4" />
                  Add Staff
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Add Staff Member</DialogTitle>
                  <DialogDescription>Add a new staff member or assign a role to an existing member</DialogDescription>
                </DialogHeader>
                <div className="space-y-4 py-4">
                  <div className="space-y-2">
                    <Label>Select Existing Member (Optional)</Label>
                    <Select value={formData.member_id} onValueChange={handleSelectMember}>
                      <SelectTrigger>
                        <SelectValue placeholder="Select a member..." />
                      </SelectTrigger>
                      <SelectContent>
                        {members.map((member) => (
                          <SelectItem key={member.id} value={member.id}>
                            {member.full_name} ({member.member_id})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-muted-foreground">
                      If selecting an existing member, they will use their member credentials
                    </p>
                  </div>
                  <div className="space-y-2">
                    <Label>Full Name *</Label>
                    <Input
                      value={formData.full_name}
                      onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
                      placeholder="John Doe"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Email *</Label>
                    <Input
                      type="email"
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      placeholder="john@example.com"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Phone</Label>
                    <Input
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                      placeholder="+234..."
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Role *</Label>
                    <Select
                      value={formData.role}
                      onValueChange={(value: any) => setFormData({ ...formData, role: value })}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="admin">Admin - Full Access</SelectItem>
                        <SelectItem value="loan_officer">Loan Officer - Loan Management</SelectItem>
                        <SelectItem value="auditor">Auditor - View Only</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  {!formData.member_id && (
                    <div className="space-y-2">
                      <Label>Password * (for new account)</Label>
                      <Input
                        type="password"
                        value={formData.password}
                        onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                        placeholder="Min 6 characters"
                      />
                      <p className="text-xs text-muted-foreground">
                        This password will be used by the staff member to log in
                      </p>
                    </div>
                  )}
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setIsAddDialogOpen(false)}>
                    Cancel
                  </Button>
                  <Button onClick={handleAddStaff} disabled={isLoading}>
                    {isLoading ? "Adding..." : "Add Staff"}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        </CardHeader>
        <CardContent>
          {staff.length === 0 ? (
            <div className="py-8 text-center text-muted-foreground">
              No staff members yet. Add your first staff member to delegate responsibilities.
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Last Login</TableHead>
                  <TableHead className="w-[50px]"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {staff.map((member) => {
                  const roleInfo = roleLabels[member.role]
                  const RoleIcon = roleInfo.icon
                  return (
                    <TableRow key={member.id}>
                      <TableCell className="font-medium">{member.full_name}</TableCell>
                      <TableCell>{member.email}</TableCell>
                      <TableCell>
                        <Badge variant="secondary" className={roleInfo.color}>
                          <RoleIcon className="mr-1 h-3 w-3" />
                          {roleInfo.label}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant={member.status === "active" ? "default" : "secondary"}>{member.status}</Badge>
                      </TableCell>
                      <TableCell className="text-muted-foreground text-sm">
                        {member.last_login ? new Date(member.last_login).toLocaleString() : "Never"}
                      </TableCell>
                      <TableCell>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon">
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            {member.status === "active" ? (
                              <DropdownMenuItem onClick={() => handleStatusChange(member.id, "suspended")}>
                                <UserX className="mr-2 h-4 w-4" />
                                Suspend
                              </DropdownMenuItem>
                            ) : (
                              <DropdownMenuItem onClick={() => handleStatusChange(member.id, "active")}>
                                <UserCheck className="mr-2 h-4 w-4" />
                                Activate
                              </DropdownMenuItem>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
