"use client"

import { useState } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Badge } from "@/components/ui/badge"
import { DollarSign, TrendingUp, FileText } from "lucide-react"

interface Contribution {
  id: string
  amount: number
  contribution_type: string
  contribution_date: string
  payment_method: string
  reference_number: string
  members: { full_name: string; member_id: string }
}

interface Repayment {
  id: string
  amount: number
  payment_date: string
  payment_method: string
  reference_number: string
  loans: { member_id: string; loan_amount: number }
  members: { full_name: string; member_id: string }
}

interface Props {
  contributions: Contribution[]
  repayments: Repayment[]
  organizationId: string
  totalContributions: number
  totalRepayments: number
}

export function AccountOfficerDashboard({
  contributions,
  repayments,
  organizationId,
  totalContributions,
  totalRepayments,
}: Props) {
  const [searchTerm, setSearchTerm] = useState("")
  const [filterType, setFilterType] = useState("all")

  const filteredContributions = contributions.filter((c) => {
    const matchesSearch =
      c.members?.full_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.reference_number?.toLowerCase().includes(searchTerm.toLowerCase())
    const matchesType = filterType === "all" || c.contribution_type === filterType
    return matchesSearch && matchesType
  })

  const filteredRepayments = repayments.filter(
    (r) =>
      r.members?.full_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.reference_number?.toLowerCase().includes(searchTerm.toLowerCase()),
  )

  return (
    <div className="space-y-6">
      {/* Summary Cards */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Contributions</CardTitle>
            <DollarSign className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">₦{totalContributions.toLocaleString()}</div>
            <p className="text-xs text-muted-foreground">{contributions.length} transactions</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Repayments</CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">₦{totalRepayments.toLocaleString()}</div>
            <p className="text-xs text-muted-foreground">{repayments.length} transactions</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Collections</CardTitle>
            <FileText className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">₦{(totalContributions + totalRepayments).toLocaleString()}</div>
            <p className="text-xs text-muted-foreground">Combined receipts</p>
          </CardContent>
        </Card>
      </div>

      {/* Main Content */}
      <Tabs defaultValue="contributions" className="space-y-4">
        <TabsList>
          <TabsTrigger value="contributions">Contributions</TabsTrigger>
          <TabsTrigger value="repayments">Repayments</TabsTrigger>
          <TabsTrigger value="reconciliation">Reconciliation</TabsTrigger>
        </TabsList>

        <TabsContent value="contributions" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Contribution Records</CardTitle>
              <CardDescription>View and manage member contributions</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Filters */}
              <div className="flex gap-4">
                <div className="flex-1">
                  <Input
                    placeholder="Search by member name or reference..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                  />
                </div>
                <Select value={filterType} onValueChange={setFilterType}>
                  <SelectTrigger className="w-[180px]">
                    <SelectValue placeholder="Filter by type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Types</SelectItem>
                    <SelectItem value="monthly">Monthly</SelectItem>
                    <SelectItem value="special">Special</SelectItem>
                    <SelectItem value="voluntary">Voluntary</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Contributions Table */}
              <div className="rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead>Member</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Amount</TableHead>
                      <TableHead>Method</TableHead>
                      <TableHead>Reference</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredContributions.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={6} className="text-center text-muted-foreground">
                          No contributions found
                        </TableCell>
                      </TableRow>
                    ) : (
                      filteredContributions.map((contribution) => (
                        <TableRow key={contribution.id}>
                          <TableCell>{new Date(contribution.contribution_date).toLocaleDateString()}</TableCell>
                          <TableCell>
                            <div>
                              <div className="font-medium">{contribution.members?.full_name || "N/A"}</div>
                              <div className="text-sm text-muted-foreground">{contribution.members?.member_id}</div>
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline">{contribution.contribution_type}</Badge>
                          </TableCell>
                          <TableCell className="font-medium">₦{Number(contribution.amount).toLocaleString()}</TableCell>
                          <TableCell>{contribution.payment_method}</TableCell>
                          <TableCell className="text-xs">{contribution.reference_number}</TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="repayments" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Loan Repayment Records</CardTitle>
              <CardDescription>Track member loan repayments</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex gap-4">
                <div className="flex-1">
                  <Input
                    placeholder="Search by member name or reference..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                  />
                </div>
              </div>

              <div className="rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead>Member</TableHead>
                      <TableHead>Amount</TableHead>
                      <TableHead>Method</TableHead>
                      <TableHead>Reference</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredRepayments.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={5} className="text-center text-muted-foreground">
                          No repayments found
                        </TableCell>
                      </TableRow>
                    ) : (
                      filteredRepayments.map((repayment) => (
                        <TableRow key={repayment.id}>
                          <TableCell>{new Date(repayment.payment_date).toLocaleDateString()}</TableCell>
                          <TableCell>
                            <div>
                              <div className="font-medium">{repayment.members?.full_name || "N/A"}</div>
                              <div className="text-sm text-muted-foreground">{repayment.members?.member_id}</div>
                            </div>
                          </TableCell>
                          <TableCell className="font-medium">₦{Number(repayment.amount).toLocaleString()}</TableCell>
                          <TableCell>{repayment.payment_method}</TableCell>
                          <TableCell className="text-xs">{repayment.reference_number}</TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="reconciliation" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Financial Reconciliation</CardTitle>
              <CardDescription>Reconcile expected vs actual payments</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="text-center py-12 text-muted-foreground">
                <FileText className="mx-auto h-12 w-12 mb-4" />
                <p>Reconciliation tools coming soon</p>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}
