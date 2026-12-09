"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Clock,
  CheckCircle,
  Banknote,
  FileText,
  Users,
  Wallet,
  ArrowRight,
  TrendingUp,
  AlertCircle,
} from "lucide-react"
import Link from "next/link"

interface StaffSession {
  staffDbId: string
  staffUserId: string | null
  email: string
  fullName: string
  role: string
  organizationId: string
  organizationSlug: string
  organizationName: string
}

interface LoanOfficerDashboardProps {
  organizationId: string
  staffSession: StaffSession
}

interface DashboardStats {
  pendingLoans: number
  approvedLoans: number
  disbursedLoans: number
  pendingServices: number
  totalMembers: number
  walletBalance: number
  totalDisbursed: number
  totalRepaid: number
}

export function LoanOfficerDashboard({ organizationId, staffSession }: LoanOfficerDashboardProps) {
  const router = useRouter()
  const [stats, setStats] = useState<DashboardStats | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    async function fetchStats() {
      try {
        const response = await fetch(`/api/staff/dashboard-stats?orgId=${organizationId}`)
        if (response.ok) {
          const data = await response.json()
          setStats(data)
        }
      } catch (error) {
        console.error("Failed to fetch stats:", error)
      } finally {
        setIsLoading(false)
      }
    }

    fetchStats()
  }, [organizationId])

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" }).format(amount || 0)
  }

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => (
            <Card key={i}>
              <CardContent className="p-4">
                <Skeleton className="h-4 w-20 mb-2" />
                <Skeleton className="h-8 w-16" />
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Welcome Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Welcome, {staffSession.fullName}</h1>
          <p className="text-gray-600">
            {staffSession.role === "admin" ? "Administrator Dashboard" : "Loan Officer Dashboard"} -{" "}
            {staffSession.organizationName}
          </p>
        </div>
        <Link href="/staff/loan-control">
          <Button className="bg-[#0055E7] hover:bg-[#0055E7]/90">
            <Banknote className="w-4 h-4 mr-2" />
            Go to Loan Control
            <ArrowRight className="w-4 h-4 ml-2" />
          </Button>
        </Link>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="bg-gradient-to-br from-yellow-50 to-yellow-100 border-yellow-200">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-yellow-700">Pending Loans</p>
                <p className="text-2xl font-bold text-yellow-900">{stats?.pendingLoans || 0}</p>
              </div>
              <Clock className="w-8 h-8 text-yellow-500" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-blue-50 to-blue-100 border-blue-200">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-blue-700">Ready to Disburse</p>
                <p className="text-2xl font-bold text-blue-900">{stats?.approvedLoans || 0}</p>
              </div>
              <CheckCircle className="w-8 h-8 text-blue-500" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-green-50 to-green-100 border-green-200">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-green-700">Disbursed</p>
                <p className="text-2xl font-bold text-green-900">{stats?.disbursedLoans || 0}</p>
              </div>
              <Banknote className="w-8 h-8 text-green-500" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-orange-50 to-orange-100 border-orange-200">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-orange-700">Service Apps</p>
                <p className="text-2xl font-bold text-orange-900">{stats?.pendingServices || 0}</p>
              </div>
              <FileText className="w-8 h-8 text-orange-500" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Secondary Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="bg-gradient-to-br from-[#0055E7]/5 to-[#0055E7]/10 border-[#0055E7]/20">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-[#0055E7]">Cooperative Wallet</p>
                <p className="text-xl font-bold text-[#0055E7]">{formatCurrency(stats?.walletBalance || 0)}</p>
              </div>
              <Wallet className="w-8 h-8 text-[#0055E7]" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-purple-50 to-purple-100 border-purple-200">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-purple-700">Total Repaid</p>
                <p className="text-xl font-bold text-purple-900">{formatCurrency(stats?.totalRepaid || 0)}</p>
              </div>
              <TrendingUp className="w-8 h-8 text-purple-500" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-indigo-50 to-indigo-100 border-indigo-200">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-indigo-700">Active Members</p>
                <p className="text-xl font-bold text-indigo-900">{stats?.totalMembers || 0}</p>
              </div>
              <Users className="w-8 h-8 text-indigo-500" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Quick Actions */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <AlertCircle className="w-5 h-5 text-[#0055E7]" />
            Quick Actions
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
            <Link href="/staff/loan-control" className="block">
              <Button variant="outline" className="w-full h-auto py-4 flex flex-col items-center gap-2 bg-transparent">
                <Banknote className="w-6 h-6 text-[#0055E7]" />
                <span>Manage Loans</span>
                {(stats?.pendingLoans || 0) > 0 && (
                  <Badge className="bg-yellow-500">{stats?.pendingLoans} pending</Badge>
                )}
              </Button>
            </Link>

            <Link href="/staff/members" className="block">
              <Button variant="outline" className="w-full h-auto py-4 flex flex-col items-center gap-2 bg-transparent">
                <Users className="w-6 h-6 text-[#0055E7]" />
                <span>View Members</span>
              </Button>
            </Link>

            <Link href="/staff/transactions" className="block">
              <Button variant="outline" className="w-full h-auto py-4 flex flex-col items-center gap-2 bg-transparent">
                <Wallet className="w-6 h-6 text-[#0055E7]" />
                <span>Transactions</span>
              </Button>
            </Link>

            <Link href="/staff/reports" className="block">
              <Button variant="outline" className="w-full h-auto py-4 flex flex-col items-center gap-2 bg-transparent">
                <FileText className="w-6 h-6 text-[#0055E7]" />
                <span>Reports</span>
              </Button>
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
