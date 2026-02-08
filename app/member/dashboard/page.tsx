"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { MemberNav } from "@/components/member/member-nav"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { Wallet, TrendingUp, FileText, Package, ArrowRight, CreditCard, Clock, XCircle, Building2, PiggyBank } from "lucide-react"

interface DashboardData {
  member: any
  organization: any
  wallet: any
  loans: any[]
  applications: any[]
  services: any[]
  savingsEnrollments: any[]
  savingsContributions: any[]
  totalSavings: number
  activeSavingsCount: number
}

export default function MemberDashboardPage() {
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [data, setData] = useState<DashboardData | null>(null)
  const [error, setError] = useState("")

  useEffect(() => {
    fetchDashboard()
    
    // Add listener for page visibility to refresh when tab becomes active
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        fetchDashboard()
      }
    }
    
    document.addEventListener('visibilitychange', handleVisibilityChange)
    
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [])

  const fetchDashboard = async () => {
    try {
      const res = await fetch("/api/member/dashboard", {
        credentials: "include",
      })

      if (res.status === 401) {
        router.push("/member/login")
        return
      }

      const result = await res.json()

      if (!res.ok) {
        setError(result.error || "Failed to load dashboard")
        setLoading(false)
        return
      }

      // Check if profile completion is required
      if (result.requireProfileCompletion) {
        router.push("/member/complete-profile")
        return
      }

      setData(result)
    } catch (err) {
      setError("Failed to load dashboard")
    } finally {
      setLoading(false)
    }
  }

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency: "NGN",
    }).format(amount || 0)
  }

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "approved":
      case "completed":
      case "disbursed":
        return <Badge className="bg-green-100 text-green-700">{status}</Badge>
      case "pending":
        return <Badge className="bg-yellow-100 text-yellow-700">{status}</Badge>
      case "rejected":
        return <Badge className="bg-red-100 text-red-700">{status}</Badge>
      default:
        return <Badge variant="secondary">{status}</Badge>
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-background">
        <div className="container mx-auto px-4 py-8">
          <Skeleton className="h-16 w-full mb-8" />
          <div className="grid gap-6 md:grid-cols-4 mb-8">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-32" />
            ))}
          </div>
        </div>
      </div>
    )
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Card className="max-w-md">
          <CardContent className="pt-6 text-center">
            <XCircle className="h-12 w-12 text-red-500 mx-auto mb-4" />
            <h2 className="text-xl font-bold mb-2">Error Loading Dashboard</h2>
            <p className="text-muted-foreground mb-4">{error}</p>
            <Button onClick={() => router.push("/member/login")}>Go to Login</Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  const { member, organization, wallet, loans, applications, services, savingsEnrollments, savingsContributions, totalSavings, activeSavingsCount } = data

  return (
    <div className="min-h-screen bg-background">
      <MemberNav member={member} organization={organization} />

      <main className="container mx-auto px-4 py-6 md:py-8">
        {/* Welcome Section */}
        <div className="mb-6 md:mb-8">
          <h1 className="text-2xl font-bold text-foreground md:text-3xl">
            Welcome back, {member.first_name || member.full_name?.split(" ")[0]}!
          </h1>
          <div className="flex items-center gap-2 mt-1">
            <Building2 className="h-4 w-4 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">{organization?.name}</p>
            <Badge variant="outline" className="text-xs">
              {member.member_id}
            </Badge>
          </div>
        </div>

        {/* Quick Stats */}
        <div className="grid grid-cols-2 gap-3 mb-6 md:grid-cols-4 md:gap-6 md:mb-8">
          <Card className="bg-gradient-to-br from-[#000080] to-[#000060] text-white">
            <CardHeader className="pb-2 p-4">
              <CardDescription className="text-blue-100 text-xs md:text-sm">Wallet Balance</CardDescription>
              <CardTitle className="text-xl md:text-2xl flex items-center gap-2">
                <Wallet className="h-5 w-5 md:h-6 md:w-6" />
                {formatCurrency(wallet?.balance || 0)}
              </CardTitle>
            </CardHeader>
          </Card>

          <Card className="border-l-4 border-l-green-500">
            <CardHeader className="pb-2 p-4">
              <CardDescription className="text-xs md:text-sm">Total Savings</CardDescription>
              <CardTitle className="text-xl md:text-2xl flex items-center gap-2">
                <PiggyBank className="h-5 w-5 md:h-6 md:w-6 text-green-500" />
                {formatCurrency(totalSavings || 0)}
              </CardTitle>
              <p className="text-[10px] text-muted-foreground">{activeSavingsCount || 0} active program(s)</p>
            </CardHeader>
          </Card>

          <Card>
            <CardHeader className="pb-2 p-4">
              <CardDescription className="text-xs md:text-sm">Active Loans</CardDescription>
              <CardTitle className="text-xl md:text-2xl flex items-center gap-2">
                <TrendingUp className="h-5 w-5 md:h-6 md:w-6 text-blue-500" />
                {loans?.filter((l) => l.status === "disbursed").length || 0}
              </CardTitle>
            </CardHeader>
          </Card>

          <Card>
            <CardHeader className="pb-2 p-4">
              <CardDescription className="text-xs md:text-sm">Pending Apps</CardDescription>
              <CardTitle className="text-xl md:text-2xl flex items-center gap-2">
                <Clock className="h-5 w-5 md:h-6 md:w-6 text-yellow-500" />
                {applications?.filter((a) => a.status === "pending").length || 0}
              </CardTitle>
            </CardHeader>
          </Card>
        </div>

        {/* Quick Actions */}
        <div className="grid grid-cols-2 gap-3 mb-6 md:grid-cols-5 md:gap-4 md:mb-8">
          <Card
            className="hover:shadow-md transition-shadow cursor-pointer"
            onClick={() => router.push("/member/wallet")}
          >
            <CardContent className="flex flex-col items-center p-4 text-center">
              <div className="p-3 bg-emerald-100 rounded-full mb-2">
                <Wallet className="h-5 w-5 text-emerald-600" />
              </div>
              <span className="text-sm font-medium">My Wallet</span>
            </CardContent>
          </Card>

          <Card
            className="hover:shadow-md transition-shadow cursor-pointer"
            onClick={() => router.push("/member/savings")}
          >
            <CardContent className="flex flex-col items-center p-4 text-center">
              <div className="p-3 bg-green-100 rounded-full mb-2">
                <PiggyBank className="h-5 w-5 text-green-600" />
              </div>
              <span className="text-sm font-medium">My Savings</span>
            </CardContent>
          </Card>

          <Card
            className="hover:shadow-md transition-shadow cursor-pointer"
            onClick={() => router.push("/member/loans")}
          >
            <CardContent className="flex flex-col items-center p-4 text-center">
              <div className="p-3 bg-blue-100 rounded-full mb-2">
                <TrendingUp className="h-5 w-5 text-blue-600" />
              </div>
              <span className="text-sm font-medium">Apply for Loan</span>
            </CardContent>
          </Card>

          <Card
            className="hover:shadow-md transition-shadow cursor-pointer"
            onClick={() => router.push("/member/services")}
          >
            <CardContent className="flex flex-col items-center p-4 text-center">
              <div className="p-3 bg-purple-100 rounded-full mb-2">
                <Package className="h-5 w-5 text-purple-600" />
              </div>
              <span className="text-sm font-medium">Services</span>
            </CardContent>
          </Card>

          <Card
            className="hover:shadow-md transition-shadow cursor-pointer"
            onClick={() => router.push("/member/applications")}
          >
            <CardContent className="flex flex-col items-center p-4 text-center">
              <div className="p-3 bg-orange-100 rounded-full mb-2">
                <FileText className="h-5 w-5 text-orange-600" />
              </div>
              <span className="text-sm font-medium">Applications</span>
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          {/* My Savings Programs */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-lg">My Savings</CardTitle>
                <Button asChild variant="ghost" size="sm">
                  <Link href="/member/savings">
                    View All <ArrowRight className="ml-1 h-4 w-4" />
                  </Link>
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {savingsEnrollments && savingsEnrollments.length > 0 ? (
                <div className="space-y-3">
                  {savingsEnrollments.slice(0, 3).map((enrollment: any) => (
                    <div key={enrollment.id} className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                      <div>
                        <p className="font-medium text-sm">{enrollment.savings_programs?.program_name || "Savings"}</p>
                        <p className="text-xs text-muted-foreground">
                          {enrollment.savings_programs?.program_type || "flexible"}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-semibold text-sm text-green-600">{formatCurrency(enrollment.enrolled_amount || 0)}</p>
                        <Badge variant="secondary" className="text-xs">Active</Badge>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-8">
                  <PiggyBank className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
                  <p className="text-sm text-muted-foreground">No savings programs yet</p>
                  <Button asChild size="sm" className="mt-3">
                    <Link href="/member/savings">Start Saving</Link>
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Recent Loans */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-lg">Recent Loans</CardTitle>
                <Button asChild variant="ghost" size="sm">
                  <Link href="/member/loans">
                    View All <ArrowRight className="ml-1 h-4 w-4" />
                  </Link>
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {loans && loans.length > 0 ? (
                <div className="space-y-3">
                  {loans.slice(0, 3).map((loan) => (
                    <div key={loan.id} className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                      <div>
                        <p className="font-medium text-sm">{loan.loan_types?.name || "Loan"}</p>
                        <p className="text-xs text-muted-foreground">
                          {new Date(loan.application_date).toLocaleDateString()}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-semibold text-sm">{formatCurrency(loan.loan_amount)}</p>
                        {getStatusBadge(loan.status)}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-8">
                  <TrendingUp className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
                  <p className="text-sm text-muted-foreground">No loans yet</p>
                  <Button asChild size="sm" className="mt-3">
                    <Link href="/member/loans">Apply for Loan</Link>
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Available Services */}
        <Card className="mt-6">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-lg">Available Services</CardTitle>
              <Button asChild variant="ghost" size="sm">
                <Link href="/member/services">
                  View All <ArrowRight className="ml-1 h-4 w-4" />
                </Link>
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {services && services.length > 0 ? (
              <div className="grid gap-3 md:grid-cols-3">
                {services.slice(0, 3).map((service) => (
                  <div key={service.id} className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                    <div>
                      <p className="font-medium text-sm">{service.service_name || service.name}</p>
                      <p className="text-xs text-muted-foreground">{service.category}</p>
                    </div>
                    <Button asChild size="sm" variant="outline">
                      <Link href={`/member/services/${service.id}/apply`}>Apply</Link>
                    </Button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-8">
                <Package className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
                <p className="text-sm text-muted-foreground">No services available</p>
              </div>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  )
}
