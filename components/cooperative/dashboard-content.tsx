"use client"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Users, TrendingUp, Wallet, FileText, Activity, UserCog, MessageSquare } from "lucide-react"
import { Button } from "@/components/ui/button"
import Link from "next/link"

interface DashboardContentProps {
  organization: {
    id: string
    name: string
    cooperative_id: string
    subscription_status: string
    subscription_end_date?: string | null
  }
  stats: {
    totalMembers: number
    activeLoans: number
    totalSavings: number
    pendingApplications: number
  }
}

export function CooperativeDashboardContent({ organization, stats }: DashboardContentProps) {
  return (
    <div className="container mx-auto p-6 space-y-6">
      <div>
        <h1 className="text-3xl font-bold">{organization.name}</h1>
        <p className="text-muted-foreground">
          Cooperative ID: <span className="font-mono font-bold">{organization.cooperative_id}</span>
        </p>
      </div>



      {/* Statistics */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Members</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.totalMembers}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Active Loans</CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.activeLoans}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Savings</CardTitle>
            <Wallet className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">₦{stats.totalSavings.toLocaleString()}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Pending Applications</CardTitle>
            <FileText className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.pendingApplications}</div>
          </CardContent>
        </Card>
      </div>

      {/* Quick Access Cards - Updated colors from green to navy theme */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <Card className="border-[#000080] bg-gradient-to-br from-[#000080]/5 to-[#000080]/10">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-[#000080]">
              <Wallet className="h-6 w-6 text-[#000080]" />
              Cooperative Wallet
            </CardTitle>
            <CardDescription className="text-[#000080]/70">
              Manage deposits, withdrawals, and view balance
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Link href="/auth/cooperative/wallet">
              <Button className="w-full bg-[#000080] hover:bg-[#000060]">Manage Wallet</Button>
            </Link>
          </CardContent>
        </Card>

        <Card className="border-orange-500 bg-gradient-to-br from-orange-50 to-orange-100">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-orange-900">
              <MessageSquare className="h-6 w-6 text-orange-600" />
              Send SMS to Members
            </CardTitle>
            <CardDescription className="text-orange-700">Send custom SMS messages to your members</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Link href="/auth/cooperative/sms">
              <Button className="w-full bg-orange-600 hover:bg-orange-700">Send SMS</Button>
            </Link>
          </CardContent>
        </Card>

        <Card className="border-[#1a0c5b] bg-gradient-to-br from-[#1a0c5b]/5 to-[#1a0c5b]/10">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-[#1a0c5b]">
              <UserCog className="h-6 w-6 text-[#1a0c5b]" />
              Staff Management
            </CardTitle>
            <CardDescription className="text-[#1a0c5b]/70">Manage staff members and roles</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Link href="/auth/cooperative/staff">
              <Button className="w-full bg-[#1a0c5b] hover:bg-[#150a4a]">Manage Staff</Button>
            </Link>
          </CardContent>
        </Card>

        <Card className="border-purple-500 bg-gradient-to-br from-purple-50 to-purple-100">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-purple-900">
              <Activity className="h-6 w-6 text-purple-600" />
              Staff Activity Monitoring
            </CardTitle>
            <CardDescription className="text-purple-700">Track staff actions and activities</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Link href="/auth/cooperative/staff-monitoring">
              <Button className="w-full bg-purple-600 hover:bg-purple-700">View Activity Logs</Button>
            </Link>
          </CardContent>
        </Card>
      </div>

      {/* Subscription Status */}
      <Card>
        <CardHeader>
          <CardTitle>Subscription Status</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            <p>
              Status: <span className="font-semibold capitalize">{organization.subscription_status}</span>
            </p>
            {organization.subscription_end_date && (
              <p>
                Expires:{" "}
                <span className="font-semibold">
                  {new Date(organization.subscription_end_date).toLocaleDateString()}
                </span>
              </p>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

