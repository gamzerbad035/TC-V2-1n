"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { MemberNav } from "@/components/member/member-nav"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { TrendingUp, Plus, Loader2, AlertTriangle } from "lucide-react"
import { toast } from "sonner"
import Link from "next/link"

export default function MemberLoansPage() {
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [member, setMember] = useState<any>(null)
  const [organization, setOrganization] = useState<any>(null)
  const [loans, setLoans] = useState<any[]>([])
  const [loanTypes, setLoanTypes] = useState<any[]>([])
  const [applyDialogOpen, setApplyDialogOpen] = useState(false)
  const [applying, setApplying] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [formData, setFormData] = useState({
    loanTypeId: "",
    amount: "",
    duration: "",
    purpose: "",
  })

  useEffect(() => {
    fetchData()
  }, [])

  const fetchData = async () => {
    console.log("[v0] Fetching loans and loan types...")
    setError(null)
    
    try {
      const [loansRes, typesRes] = await Promise.all([
        fetch("/api/member/loans", { credentials: "include" }),
        fetch("/api/member/loan-types", { credentials: "include" }),
      ])

      if (loansRes.status === 401) {
        router.push("/member/login")
        return
      }

      const loansData = await loansRes.json()
      const typesData = await typesRes.json()

      console.log("[v0] Loans data:", { 
        memberFound: !!loansData.member, 
        loanCount: loansData.loans?.length || 0 
      })
      console.log("[v0] Loan types data:", { 
        typesCount: typesData.loanTypes?.length || 0,
        error: typesData.error 
      })

      if (loansData.error) {
        throw new Error(loansData.error)
      }

      if (typesData.error) {
        console.error("[v0] Loan types error:", typesData.error)
        setError("Failed to load loan types. " + (typesData.details || ""))
        toast.error("Failed to load loan types: " + (typesData.details || typesData.error))
      }

      setMember(loansData.member)
      setOrganization(loansData.organization)
      setLoans(loansData.loans || [])
      setLoanTypes(typesData.loanTypes || [])
    } catch (error: any) {
      console.error("[v0] Error fetching data:", error)
      const errorMsg = error?.message || "Failed to load loan data"
      setError(errorMsg)
      toast.error(errorMsg)
    } finally {
      setLoading(false)
    }
  }

  const handleApply = async () => {
    if (!formData.loanTypeId || !formData.amount || !formData.duration) {
      toast.error("Please fill all required fields")
      return
    }

    setApplying(true)

    try {
      const res = await fetch("/api/member/loans/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(formData),
      })

      const data = await res.json()

      if (!res.ok) {
        if (data.bankDetailsRequired) {
          toast.error(data.error, {
            action: {
              label: "Go to Profile",
              onClick: () => router.push("/member/profile"),
            },
            duration: 10000,
          })
        } else {
          toast.error(data.error || "Failed to apply for loan")
        }
        setApplying(false)
        return
      }

      toast.success("Loan application submitted successfully")
      setApplyDialogOpen(false)
      setFormData({ loanTypeId: "", amount: "", duration: "", purpose: "" })
      fetchData()
    } catch (error) {
      toast.error("An error occurred. Please try again.")
    } finally {
      setApplying(false)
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
        return <Badge className="bg-blue-100 text-blue-700">Approved</Badge>
      case "disbursed":
        return <Badge className="bg-green-100 text-green-700">Active</Badge>
      case "pending":
        return <Badge className="bg-yellow-100 text-yellow-700">Pending</Badge>
      case "rejected":
        return <Badge className="bg-red-100 text-red-700">Rejected</Badge>
      case "completed":
        return <Badge className="bg-gray-100 text-gray-700">Completed</Badge>
      default:
        return <Badge variant="secondary">{status}</Badge>
    }
  }

  const selectedLoanType = loanTypes.find((lt) => lt.id === formData.loanTypeId)

  // Members can apply if they have a virtual account number (from wallet) OR bank details
  const hasVirtualAccount = member?.virtual_account_number
  const hasBankDetails = member?.bank_account_number && member?.bank_account_name && member?.bank_code
  const canApplyForLoan = hasVirtualAccount || hasBankDetails

  if (loading) {
    return (
      <div className="min-h-screen bg-background">
        <div className="container mx-auto px-4 py-8">
          <Skeleton className="h-8 w-48 mb-8" />
          <Skeleton className="h-64" />
        </div>
      </div>
    )
  }

  if (!member) return null

  const activeLoans = loans.filter((l) => l.status === "disbursed")
  const pendingLoans = loans.filter((l) => l.status === "pending" || l.status === "approved")

  return (
    <div className="min-h-screen bg-background">
      <MemberNav member={member} organization={organization} />

      <main className="container mx-auto px-4 py-6 md:py-8">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold text-foreground md:text-3xl">My Loans</h1>
            <p className="text-sm text-muted-foreground">View and manage your loan applications</p>
          </div>
          <Dialog open={applyDialogOpen} onOpenChange={setApplyDialogOpen}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="h-4 w-4 mr-2" />
                Apply for Loan
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle>Apply for Loan</DialogTitle>
                <DialogDescription>Fill in the details to submit your loan application</DialogDescription>
              </DialogHeader>

              {!canApplyForLoan ? (
                <>
                  <Alert variant="destructive" className="mt-4">
                    <AlertTriangle className="h-4 w-4" />
                    <AlertTitle>Account Setup Required</AlertTitle>
                    <AlertDescription>
                      Your account is being set up. Please wait for your virtual account to be generated or add bank
                      details to apply for a loan.
                    </AlertDescription>
                  </Alert>
                  <DialogFooter className="mt-4">
                    <Button variant="outline" onClick={() => setApplyDialogOpen(false)}>
                      Close
                    </Button>
                    <Button asChild>
                      <Link href="/member/profile">Update Profile</Link>
                    </Button>
                  </DialogFooter>
                </>
              ) : (
                <>
                  <div className="space-y-4 pt-4">
                    <div className="space-y-2">
                      <Label>Loan Type *</Label>
                      <Select
                        value={formData.loanTypeId}
                        onValueChange={(value) => setFormData({ ...formData, loanTypeId: value })}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Select loan type" />
                        </SelectTrigger>
                        <SelectContent>
                          {loanTypes.map((lt) => (
                            <SelectItem key={lt.id} value={lt.id}>
                              {lt.name} ({lt.interest_rate}% interest)
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    {selectedLoanType && (
                      <div className="p-3 bg-muted rounded-lg text-sm">
                        <p>
                          Min: {formatCurrency(selectedLoanType.min_amount)} - Max:{" "}
                          {formatCurrency(selectedLoanType.max_amount)}
                        </p>
                        <p>
                          Duration: {selectedLoanType.min_duration_months} - {selectedLoanType.max_duration_months}{" "}
                          months
                        </p>
                      </div>
                    )}

                    <div className="space-y-2">
                      <Label>Amount (NGN) *</Label>
                      <Input
                        type="number"
                        placeholder="Enter loan amount"
                        value={formData.amount}
                        onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                      />
                    </div>

                    <div className="space-y-2">
                      <Label>Duration (Months) *</Label>
                      <Input
                        type="number"
                        placeholder="Enter duration"
                        value={formData.duration}
                        onChange={(e) => setFormData({ ...formData, duration: e.target.value })}
                      />
                    </div>

                    <div className="space-y-2">
                      <Label>Purpose</Label>
                      <Textarea
                        placeholder="What is this loan for?"
                        value={formData.purpose}
                        onChange={(e) => setFormData({ ...formData, purpose: e.target.value })}
                      />
                    </div>

                    <div className="p-3 bg-green-50 rounded-lg text-sm border border-green-200">
                      <p className="font-medium text-green-800 mb-1">Disbursement Account</p>
                      {hasVirtualAccount ? (
                        <>
                          <p className="text-green-700">TrustCoop Wallet</p>
                          <p className="text-green-700 font-mono">{member.virtual_account_number}</p>
                          <p className="text-xs text-green-600 mt-1">Funds will be credited to your wallet</p>
                        </>
                      ) : (
                        <>
                          <p className="text-green-700">{member.bank_account_name}</p>
                          <p className="text-green-700">{member.bank_account_number}</p>
                        </>
                      )}
                    </div>
                  </div>
                  <DialogFooter className="mt-4">
                    <Button variant="outline" onClick={() => setApplyDialogOpen(false)} disabled={applying}>
                      Cancel
                    </Button>
                    <Button onClick={handleApply} disabled={applying}>
                      {applying ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Submitting...
                        </>
                      ) : (
                        "Submit Application"
                      )}
                    </Button>
                  </DialogFooter>
                </>
              )}
            </DialogContent>
          </Dialog>
        </div>

        {error && (
          <Alert variant="destructive" className="mb-6">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>Error Loading Data</AlertTitle>
            <AlertDescription className="flex items-center justify-between">
              <span>{error}</span>
              <Button size="sm" variant="outline" className="ml-4" onClick={() => fetchData()}>
                Retry
              </Button>
            </AlertDescription>
          </Alert>
        )}

        {!canApplyForLoan && !error && (
          <Alert variant="destructive" className="mb-6">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>Account Setup Required</AlertTitle>
            <AlertDescription className="flex items-center justify-between">
              <span>Your account is being set up. Please wait for approval or update your profile.</span>
              <Button asChild size="sm" variant="outline" className="ml-4 bg-transparent">
                <Link href="/member/profile">Update Profile</Link>
              </Button>
            </AlertDescription>
          </Alert>
        )}
        
        {loanTypes.length === 0 && !loading && !error && (
          <Alert className="mb-6">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>No Loan Types Available</AlertTitle>
            <AlertDescription>
              Your cooperative has not set up any loan types yet. Please contact your administrator.
            </AlertDescription>
          </Alert>
        )}

        {/* Summary Cards */}
        <div className="grid grid-cols-2 gap-4 mb-6 md:grid-cols-4">
          <Card>
            <CardHeader className="pb-2 p-4">
              <CardDescription className="text-xs">Active Loans</CardDescription>
              <CardTitle className="text-2xl">{activeLoans.length}</CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2 p-4">
              <CardDescription className="text-xs">Pending</CardDescription>
              <CardTitle className="text-2xl">{pendingLoans.length}</CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2 p-4">
              <CardDescription className="text-xs">Total Borrowed</CardDescription>
              <CardTitle className="text-xl">{formatCurrency(member.total_loans || 0)}</CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2 p-4">
              <CardDescription className="text-xs">Outstanding</CardDescription>
              <CardTitle className="text-xl text-red-600">
                {formatCurrency(activeLoans.reduce((sum, l) => sum + (l.balance || 0), 0))}
              </CardTitle>
            </CardHeader>
          </Card>
        </div>

        {/* Loans List */}
        <Tabs defaultValue="all">
          <TabsList className="mb-4">
            <TabsTrigger value="all">All Loans</TabsTrigger>
            <TabsTrigger value="active">Active</TabsTrigger>
            <TabsTrigger value="pending">Pending</TabsTrigger>
          </TabsList>

          <TabsContent value="all">
            <LoansList loans={loans} formatCurrency={formatCurrency} getStatusBadge={getStatusBadge} />
          </TabsContent>
          <TabsContent value="active">
            <LoansList loans={activeLoans} formatCurrency={formatCurrency} getStatusBadge={getStatusBadge} />
          </TabsContent>
          <TabsContent value="pending">
            <LoansList loans={pendingLoans} formatCurrency={formatCurrency} getStatusBadge={getStatusBadge} />
          </TabsContent>
        </Tabs>
      </main>
    </div>
  )
}

function LoansList({ loans, formatCurrency, getStatusBadge }: any) {
  if (loans.length === 0) {
    return (
      <Card>
        <CardContent className="py-12 text-center">
          <TrendingUp className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
          <h3 className="text-lg font-medium">No loans found</h3>
          <p className="text-sm text-muted-foreground">Apply for a loan to get started</p>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-4">
      {loans.map((loan: any) => (
        <Card key={loan.id}>
          <CardContent className="p-4">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-semibold">{loan.loan_types?.name || "Loan"}</h3>
                <p className="text-sm text-muted-foreground">
                  Applied: {new Date(loan.application_date).toLocaleDateString()}
                </p>
                {loan.purpose && <p className="text-sm mt-1">{loan.purpose}</p>}
              </div>
              {getStatusBadge(loan.status)}
            </div>
            <div className="grid grid-cols-3 gap-4 mt-4 pt-4 border-t">
              <div>
                <p className="text-xs text-muted-foreground">Amount</p>
                <p className="font-semibold">{formatCurrency(loan.loan_amount)}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Interest</p>
                <p className="font-semibold">{loan.interest_rate}%</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Duration</p>
                <p className="font-semibold">{loan.duration_months} months</p>
              </div>
            </div>
            {loan.status === "disbursed" && (
              <div className="mt-4 pt-4 border-t">
                <div className="flex justify-between text-sm">
                  <span>Balance:</span>
                  <span className="font-semibold text-red-600">{formatCurrency(loan.balance)}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span>Monthly Payment:</span>
                  <span>{formatCurrency(loan.monthly_payment)}</span>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  )
}
