"use client"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Wallet, TrendingUp, Clock, PiggyBank } from "lucide-react"
import { MemberNav } from "@/components/member/member-nav"
import { Button } from "@/components/ui/button"
import Link from "next/link"
import { Badge } from "@/components/ui/badge"

export function MemberDashboardClient({ data }: { data: any }) {
  const {
    member,
    session,
    totalSavings,
    activeLoans,
    totalLoanBalance,
    pendingApplications,
    walletBalance,
    availableLoanTypes,
    featuredServices,
    contributions,
  } = data

  const organization = member.organizations

  return (
    <div className="min-h-screen bg-background">
      <MemberNav member={member} session={session} />

      <main className="container mx-auto px-4 py-4 md:p-6">
        <div className="mb-6 md:mb-8">
          <h1 className="text-2xl font-bold text-foreground md:text-3xl">
            Welcome back, {member.full_name?.split(" ")[0] || member.first_name}!
          </h1>
          <p className="text-sm text-muted-foreground md:text-base">
            {organization.name} | Member ID: {member.member_id}
          </p>
        </div>

        {/* Stats Cards */}
        <div className="mb-6 grid grid-cols-2 gap-3 md:mb-8 md:gap-6 lg:grid-cols-4">
          <Card className="border-l-4 border-l-[#000080]">
            <CardHeader className="flex flex-row items-center justify-between p-3 pb-1 md:p-6 md:pb-2">
              <CardTitle className="text-xs font-medium text-muted-foreground md:text-sm">Wallet Balance</CardTitle>
              <Wallet className="h-4 w-4 text-[#000080] md:h-5 md:w-5" />
            </CardHeader>
            <CardContent className="p-3 pt-0 md:p-6 md:pt-0">
              <div className="text-lg font-bold text-foreground md:text-3xl">₦{walletBalance.toLocaleString()}</div>
              <Link href="/member/wallet">
                <Button variant="link" className="h-auto p-0 text-xs text-[#000080]">
                  View Wallet
                </Button>
              </Link>
            </CardContent>
          </Card>

          <Card className="border-l-4 border-l-green-500">
            <CardHeader className="flex flex-row items-center justify-between p-3 pb-1 md:p-6 md:pb-2">
              <CardTitle className="text-xs font-medium text-muted-foreground md:text-sm">Total Savings</CardTitle>
              <PiggyBank className="h-4 w-4 text-green-500 md:h-5 md:w-5" />
            </CardHeader>
            <CardContent className="p-3 pt-0 md:p-6 md:pt-0">
              <div className="text-lg font-bold text-foreground md:text-3xl">₦{totalSavings.toLocaleString()}</div>
              <p className="text-[10px] text-muted-foreground md:mt-1 md:text-xs">
                {contributions.length} contributions
              </p>
            </CardContent>
          </Card>

          <Card className="border-l-4 border-l-blue-500">
            <CardHeader className="flex flex-row items-center justify-between p-3 pb-1 md:p-6 md:pb-2">
              <CardTitle className="text-xs font-medium text-muted-foreground md:text-sm">Loan Balance</CardTitle>
              <TrendingUp className="h-4 w-4 text-blue-500 md:h-5 md:w-5" />
            </CardHeader>
            <CardContent className="p-3 pt-0 md:p-6 md:pt-0">
              <div className="text-lg font-bold text-foreground md:text-3xl">₦{totalLoanBalance.toLocaleString()}</div>
              <p className="text-[10px] text-muted-foreground md:mt-1 md:text-xs">
                {activeLoans.length} active loan(s)
              </p>
            </CardContent>
          </Card>

          <Card className="border-l-4 border-l-orange-500">
            <CardHeader className="flex flex-row items-center justify-between p-3 pb-1 md:p-6 md:pb-2">
              <CardTitle className="text-xs font-medium text-muted-foreground md:text-sm">Pending</CardTitle>
              <Clock className="h-4 w-4 text-orange-500 md:h-5 md:w-5" />
            </CardHeader>
            <CardContent className="p-3 pt-0 md:p-6 md:pt-0">
              <div className="text-lg font-bold text-foreground md:text-3xl">{pendingApplications}</div>
              <p className="text-[10px] text-muted-foreground md:mt-1 md:text-sm">Awaiting approval</p>
            </CardContent>
          </Card>
        </div>

        {/* Available Loan Types */}
        {availableLoanTypes.length > 0 && (
          <div className="mb-6 md:mb-8">
            <div className="mb-3 flex items-center justify-between md:mb-4">
              <div>
                <h2 className="text-lg font-bold md:text-2xl">Available Loan Products</h2>
                <p className="text-xs text-muted-foreground md:text-sm">Apply for loans from your cooperative</p>
              </div>
              <Link href="/member/services">
                <Button variant="outline" size="sm">
                  View All
                </Button>
              </Link>
            </div>

            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {availableLoanTypes.map((loanType: any) => (
                <Card key={loanType.id} className="transition-shadow hover:shadow-lg">
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-lg">{loanType.name}</CardTitle>
                      <Badge variant="secondary">{loanType.code}</Badge>
                    </div>
                    <CardDescription>{loanType.description}</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="grid grid-cols-2 gap-2 text-sm">
                      <div>
                        <p className="text-muted-foreground">Interest Rate</p>
                        <p className="font-semibold text-primary">{loanType.interest_rate}%</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">Loan Range</p>
                        <p className="font-semibold">
                          ₦{Number(loanType.min_amount).toLocaleString()} - ₦
                          {Number(loanType.max_amount).toLocaleString()}
                        </p>
                      </div>
                    </div>
                    <Link href={`/member/apply-loan?loan_type=${loanType.id}`}>
                      <Button className="w-full">Apply Now</Button>
                    </Link>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        )}

        {/* Featured Services */}
        {featuredServices.length > 0 && (
          <div className="mb-6 md:mb-8">
            <div className="mb-3 flex items-center justify-between md:mb-4">
              <div>
                <h2 className="text-lg font-bold md:text-2xl">Available Services</h2>
                <p className="text-xs text-muted-foreground md:text-sm">Explore services from your cooperative</p>
              </div>
              <Link href="/member/services">
                <Button variant="outline" size="sm">
                  View All
                </Button>
              </Link>
            </div>

            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {featuredServices.map((service: any) => (
                <Card key={service.id} className="transition-shadow hover:shadow-lg">
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-lg">{service.service_name}</CardTitle>
                      <Badge variant="secondary">{service.category}</Badge>
                    </div>
                    <CardDescription>{service.description}</CardDescription>
                  </CardHeader>
                  <CardContent>
                    {service.price && (
                      <p className="mb-3 text-lg font-semibold text-primary">
                        ₦{Number(service.price).toLocaleString()}
                      </p>
                    )}
                    <Link href={`/member/services/${service.id}/apply`}>
                      <Button className="w-full">Apply Now</Button>
                    </Link>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        )}

        {/* Recent Contributions */}
        {contributions.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>Recent Contributions</CardTitle>
              <CardDescription>Your latest savings</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {contributions.slice(0, 5).map((contribution: any) => (
                  <div key={contribution.id} className="flex items-center justify-between rounded-lg border p-3">
                    <div>
                      <p className="font-medium">{new Date(contribution.contribution_date).toLocaleDateString()}</p>
                      <p className="text-sm capitalize text-muted-foreground">{contribution.contribution_type}</p>
                    </div>
                    <span className="font-semibold text-green-600">
                      +₦{Number(contribution.amount).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}
      </main>
    </div>
  )
}
