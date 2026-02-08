"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Progress } from "@/components/ui/progress"
import { Separator } from "@/components/ui/separator"
import {
  Users,
  TrendingUp,
  DollarSign,
  Calendar,
  Target,
  Activity,
  ArrowLeft,
  UserPlus,
  Download,
  BarChart3,
  Clock,
} from "lucide-react"
import { format } from "date-fns"

interface ProgramDetailProps {
  programId: string
  onBack: () => void
}

interface Analytics {
  program_name: string
  program_type: string
  is_active: boolean
  enrollment_open: boolean
  max_participants: number | null
  current_participants: number
  total_contributions_target: number | null
  total_contributions_actual: number
  total_enrollments: number
  active_enrollments: number
  total_amount_contributed: number
  avg_contribution_per_member: number
  last_contribution_date: string | null
  total_contribution_transactions: number
  capacity_percentage: number | null
  target_achievement_percentage: number | null
}

interface Enrollment {
  id: string
  enrollment_date: string
  enrollment_status: string
  enrolled_amount: number
  target_amount: number | null
  total_contributed: number
  last_contribution_date: string | null
  contribution_count: number
  members: {
    id: string
    member_number: string
    full_name: string
    email: string
    phone: string
    status: string
  }
}

interface Contribution {
  id: string
  amount: number
  contribution_date: string
  payment_method: string
  status: string
  members: {
    full_name: string
    member_number: string
  }
}

export function SavingsProgramDetail({ programId, onBack }: ProgramDetailProps) {
  const [analytics, setAnalytics] = useState<Analytics | null>(null)
  const [enrollments, setEnrollments] = useState<Enrollment[]>([])
  const [contributions, setContributions] = useState<Contribution[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetchProgramData()
  }, [programId])

  const fetchProgramData = async () => {
    try {
      console.log("[v0] Fetching program analytics for:", programId)
      const response = await fetch(`/api/cooperative/savings-programs/${programId}/analytics`, {
        credentials: "include",
      })
      
      console.log("[v0] Analytics API response:", response.status)
      
      if (response.ok) {
        const data = await response.json()
        console.log("[v0] Analytics data:", data)
        
        // If analytics view is null, fetch program details directly as fallback
        if (!data.analytics) {
          console.log("[v0] Analytics null, fetching program details directly...")
          const fallbackResponse = await fetch(`/api/cooperative/savings-programs/${programId}`, {
            credentials: "include",
          })
          
          if (fallbackResponse.ok) {
            const programData = await fallbackResponse.json()
            console.log("[v0] Fallback program data:", programData)
            
            // Create basic analytics object from program data
            setAnalytics({
              program_name: programData.program_name,
              program_type: programData.program_type,
              is_active: programData.is_active,
              enrollment_open: programData.enrollment_open,
              max_participants: programData.max_participants,
              current_participants: programData.current_participants || 0,
              total_contributions_target: programData.total_contributions_target,
              total_contributions_actual: programData.total_contributions_actual || 0,
              total_enrollments: 0,
              active_enrollments: 0,
              total_amount_contributed: 0,
              avg_contribution_per_member: 0,
              last_contribution_date: null,
              total_contribution_transactions: 0,
              capacity_percentage: null,
              target_achievement_percentage: null,
            })
          }
        } else {
          setAnalytics(data.analytics)
        }
        
        setEnrollments(data.enrollments || [])
        setContributions(data.recentContributions || [])
      } else {
        const errorData = await response.json()
        console.error("[v0] Failed to fetch analytics:", errorData)
      }
    } catch (error) {
      console.error("[v0] Error fetching program data:", error)
    } finally {
      setLoading(false)
    }
  }

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency: "NGN",
    }).format(amount)
  }

  const getStatusColor = (status: string) => {
    const colors: Record<string, string> = {
      active: "bg-green-100 text-green-800",
      inactive: "bg-gray-100 text-gray-800",
      suspended: "bg-yellow-100 text-yellow-800",
      completed: "bg-blue-100 text-blue-800",
    }
    return colors[status] || "bg-gray-100 text-gray-800"
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center p-8">
        <div className="text-muted-foreground">Loading program details...</div>
      </div>
    )
  }

  if (!analytics) {
    return (
      <div className="p-8">
        <Button onClick={onBack} variant="ghost">
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back
        </Button>
        <p className="mt-4 text-muted-foreground">Program not found</p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Button onClick={onBack} variant="ghost" size="sm">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back
          </Button>
          <div>
            <h2 className="text-2xl font-bold text-foreground">{analytics.program_name}</h2>
            <div className="flex items-center gap-2 mt-1">
              <Badge variant="outline" className="capitalize">
                {analytics.program_type}
              </Badge>
              <Badge className={analytics.is_active ? "bg-green-100 text-green-800" : "bg-gray-100 text-gray-800"}>
                {analytics.is_active ? "Active" : "Inactive"}
              </Badge>
              <Badge className={analytics.enrollment_open ? "bg-blue-100 text-blue-800" : "bg-gray-100 text-gray-800"}>
                {analytics.enrollment_open ? "Enrollment Open" : "Enrollment Closed"}
              </Badge>
            </div>
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm">
            <Download className="mr-2 h-4 w-4" />
            Export
          </Button>
          <Button variant="outline" size="sm">
            <BarChart3 className="mr-2 h-4 w-4" />
            Reports
          </Button>
        </div>
      </div>

      {/* Key Metrics */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Members</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{analytics.current_participants}</div>
            {analytics.max_participants && (
              <div className="mt-2">
                <div className="text-xs text-muted-foreground mb-1">
                  {analytics.current_participants} / {analytics.max_participants} capacity
                </div>
                <Progress value={analytics.capacity_percentage || 0} className="h-2" />
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Contributions</CardTitle>
            <DollarSign className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatCurrency(analytics.total_amount_contributed)}</div>
            {analytics.total_contributions_target && (
              <div className="mt-2">
                <div className="text-xs text-muted-foreground mb-1">
                  Target: {formatCurrency(analytics.total_contributions_target)}
                </div>
                <Progress value={analytics.target_achievement_percentage || 0} className="h-2" />
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Avg per Member</CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatCurrency(analytics.avg_contribution_per_member)}</div>
            <p className="text-xs text-muted-foreground mt-2">
              {analytics.active_enrollments} active enrollments
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Transactions</CardTitle>
            <Activity className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{analytics.total_contribution_transactions}</div>
            <p className="text-xs text-muted-foreground mt-2">
              {analytics.last_contribution_date
                ? `Last: ${format(new Date(analytics.last_contribution_date), "MMM dd, yyyy")}`
                : "No contributions yet"}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Detailed Tabs */}
      <Tabs defaultValue="members" className="w-full">
        <TabsList>
          <TabsTrigger value="members">Members ({enrollments.length})</TabsTrigger>
          <TabsTrigger value="contributions">Contributions ({contributions.length})</TabsTrigger>
          <TabsTrigger value="analytics">Analytics</TabsTrigger>
        </TabsList>

        <TabsContent value="members" className="space-y-4">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle>Enrolled Members</CardTitle>
                  <CardDescription>Members participating in this savings program</CardDescription>
                </div>
                <Button size="sm">
                  <UserPlus className="mr-2 h-4 w-4" />
                  Add Member
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Member</TableHead>
                    <TableHead>Member Number</TableHead>
                    <TableHead>Enrollment Date</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Total Contributed</TableHead>
                    <TableHead className="text-right">Target Amount</TableHead>
                    <TableHead className="text-right">Contributions</TableHead>
                    <TableHead>Last Contribution</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {enrollments.map((enrollment) => (
                    <TableRow key={enrollment.id}>
                      <TableCell>
                        <div>
                          <div className="font-medium">{enrollment.members.full_name}</div>
                          <div className="text-sm text-muted-foreground">{enrollment.members.email}</div>
                        </div>
                      </TableCell>
                      <TableCell>{enrollment.members.member_number}</TableCell>
                      <TableCell>{format(new Date(enrollment.enrollment_date), "MMM dd, yyyy")}</TableCell>
                      <TableCell>
                        <Badge className={getStatusColor(enrollment.enrollment_status)}>
                          {enrollment.enrollment_status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right font-medium">
                        {formatCurrency(enrollment.total_contributed)}
                      </TableCell>
                      <TableCell className="text-right">
                        {enrollment.target_amount ? formatCurrency(enrollment.target_amount) : "-"}
                      </TableCell>
                      <TableCell className="text-right">{enrollment.contribution_count}</TableCell>
                      <TableCell>
                        {enrollment.last_contribution_date
                          ? format(new Date(enrollment.last_contribution_date), "MMM dd, yyyy")
                          : "No contributions"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              {enrollments.length === 0 && (
                <div className="text-center py-8 text-muted-foreground">
                  No members enrolled yet
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="contributions" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Recent Contributions</CardTitle>
              <CardDescription>Latest savings contributions from members</CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Member</TableHead>
                    <TableHead>Member Number</TableHead>
                    <TableHead>Amount</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Payment Method</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {contributions.map((contribution) => (
                    <TableRow key={contribution.id}>
                      <TableCell className="font-medium">{contribution.members.full_name}</TableCell>
                      <TableCell>{contribution.members.member_number}</TableCell>
                      <TableCell className="font-medium">{formatCurrency(contribution.amount)}</TableCell>
                      <TableCell>{format(new Date(contribution.contribution_date), "MMM dd, yyyy HH:mm")}</TableCell>
                      <TableCell className="capitalize">{contribution.payment_method}</TableCell>
                      <TableCell>
                        <Badge className={getStatusColor(contribution.status)}>{contribution.status}</Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              {contributions.length === 0 && (
                <div className="text-center py-8 text-muted-foreground">
                  No contributions yet
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="analytics" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Enrollment Statistics</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex justify-between items-center">
                  <span className="text-sm text-muted-foreground">Total Enrollments</span>
                  <span className="text-lg font-bold">{analytics.total_enrollments}</span>
                </div>
                <Separator />
                <div className="flex justify-between items-center">
                  <span className="text-sm text-muted-foreground">Active Members</span>
                  <span className="text-lg font-bold">{analytics.active_enrollments}</span>
                </div>
                <Separator />
                <div className="flex justify-between items-center">
                  <span className="text-sm text-muted-foreground">Inactive Members</span>
                  <span className="text-lg font-bold">
                    {analytics.total_enrollments - analytics.active_enrollments}
                  </span>
                </div>
                <Separator />
                <div className="flex justify-between items-center">
                  <span className="text-sm text-muted-foreground">Capacity Used</span>
                  <span className="text-lg font-bold">
                    {analytics.capacity_percentage ? `${analytics.capacity_percentage.toFixed(1)}%` : "N/A"}
                  </span>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Financial Summary</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex justify-between items-center">
                  <span className="text-sm text-muted-foreground">Total Contributed</span>
                  <span className="text-lg font-bold">{formatCurrency(analytics.total_amount_contributed)}</span>
                </div>
                <Separator />
                <div className="flex justify-between items-center">
                  <span className="text-sm text-muted-foreground">Target Amount</span>
                  <span className="text-lg font-bold">
                    {analytics.total_contributions_target
                      ? formatCurrency(analytics.total_contributions_target)
                      : "No target"}
                  </span>
                </div>
                <Separator />
                <div className="flex justify-between items-center">
                  <span className="text-sm text-muted-foreground">Average per Member</span>
                  <span className="text-lg font-bold">{formatCurrency(analytics.avg_contribution_per_member)}</span>
                </div>
                <Separator />
                <div className="flex justify-between items-center">
                  <span className="text-sm text-muted-foreground">Target Achievement</span>
                  <span className="text-lg font-bold">
                    {analytics.target_achievement_percentage
                      ? `${analytics.target_achievement_percentage.toFixed(1)}%`
                      : "N/A"}
                  </span>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  )
}
