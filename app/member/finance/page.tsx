"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { MemberNav } from "@/components/member/member-nav"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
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
import { ScrollArea } from "@/components/ui/scroll-area"
import { Separator } from "@/components/ui/separator"
import {
  Wallet,
  ArrowDownToLine,
  ArrowUpFromLine,
  Loader2,
  Eye,
  EyeOff,
  Plus,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  PiggyBank,
} from "lucide-react"
import { toast } from "sonner"
import { MemberSavings } from "@/components/member/member-savings"

const NIGERIAN_BANKS = [
  { code: "044", name: "Access Bank" },
  { code: "023", name: "Citibank" },
  { code: "050", name: "Ecobank" },
  { code: "070", name: "Fidelity Bank" },
  { code: "011", name: "First Bank" },
  { code: "214", name: "First City Monument Bank" },
  { code: "058", name: "GTBank" },
  { code: "030", name: "Heritage Bank" },
  { code: "301", name: "Jaiz Bank" },
  { code: "082", name: "Keystone Bank" },
  { code: "076", name: "Polaris Bank" },
  { code: "039", name: "Stanbic IBTC Bank" },
  { code: "232", name: "Sterling Bank" },
  { code: "032", name: "Union Bank" },
  { code: "033", name: "United Bank for Africa" },
  { code: "215", name: "Unity Bank" },
  { code: "035", name: "Wema Bank" },
  { code: "057", name: "Zenith Bank" },
  { code: "101", name: "Providus Bank" },
  { code: "999992", name: "Opay" },
  { code: "999991", name: "PalmPay" },
  { code: "999993", name: "Kuda Bank" },
]

export default function MemberFinancePage() {
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [member, setMember] = useState<any>(null)
  const [organization, setOrganization] = useState<any>(null)
  const [wallet, setWallet] = useState<any>(null)
  const [loans, setLoans] = useState<any[]>([])
  const [loanTypes, setLoanTypes] = useState<any[]>([])
  const [transactions, setTransactions] = useState<any[]>([])

  // Dialog states
  const [depositDialogOpen, setDepositDialogOpen] = useState(false)
  const [withdrawDialogOpen, setWithdrawDialogOpen] = useState(false)
  const [loanDialogOpen, setLoanDialogOpen] = useState(false)
  const [processing, setProcessing] = useState(false)
  const [showBalance, setShowBalance] = useState(true)

  // Form states
  const [depositAmount, setDepositAmount] = useState("")
  const [withdrawAmount, setWithdrawAmount] = useState("")

  const [loanStep, setLoanStep] = useState(1)
  const [loanForm, setLoanForm] = useState({
    loanTypeId: "",
    amount: "",
    duration: "",
    purpose: "",
    // Step 2: Address & Employment
    applicantAddress: "",
    employmentStatus: "",
    employerName: "",
    employerAddress: "",
    monthlyIncome: "",
    // Step 3: Guarantor
    guarantorName: "",
    guarantorPhone: "",
    guarantorEmail: "",
    guarantorAddress: "",
    guarantorRelationship: "",
    guarantorOccupation: "",
    // Step 4: Bank Details
    bankAccountNumber: "",
    bankAccountName: "",
    bankCode: "",
    additionalNotes: "",
  })

  // Debug function to test API connectivity - defined early so it can be called in useEffect
  const testApiConnection = async () => {
    console.log("[v0] Testing API connection...")
    try {
      const res = await fetch("/api/member/loans/test", {
        method: "GET",
        credentials: "include",
      })
      const data = await res.json()
      console.log("[v0] API test result:", data)
      
      if (data.success) {
        console.log("[v0] API connected successfully for:", data.session.email)
      } else {
        console.error("[v0] API test failed:", data.error)
      }
    } catch (error) {
      console.error("[v0] API test exception:", error)
    }
  }

  useEffect(() => {
    fetchData()
    // Test API connection on page load (silent - just logs)
    testApiConnection()
  }, [])

  const fetchData = async () => {
    console.log("[v0] ========== FETCHING FINANCE DATA ==========")
    try {
      const [walletRes, loansRes, typesRes, transactionsRes] = await Promise.all([
        fetch("/api/member/wallet", { credentials: "include" }),
        fetch("/api/member/loans", { credentials: "include" }),
        fetch("/api/member/loan-types", { credentials: "include" }),
        fetch("/api/member/transactions", { credentials: "include" }),
      ])

      console.log("[v0] Wallet response:", walletRes.status)
      console.log("[v0] Loans response:", loansRes.status)
      console.log("[v0] Types response:", typesRes.status)
      console.log("[v0] Transactions response:", transactionsRes.status)

      if (walletRes.status === 401) {
        console.log("[v0] Unauthorized, redirecting to login")
        router.push("/member/login")
        return
      }

      const walletData = await walletRes.json()
      const loansData = await loansRes.json()
      const typesData = await typesRes.json()
      const transactionsData = await transactionsRes.json()

      console.log("[v0] Loans fetched:", loansData.loans?.length || 0)
      console.log("[v0] Loan types:", typesData.loanTypes?.length || 0)
      console.log("[v0] Transactions:", transactionsData.transactions?.length || 0)

      setMember(walletData.member || loansData.member)
      setOrganization(walletData.organization || loansData.organization)
      setWallet(walletData.wallet)
      setLoans(loansData.loans || [])
      setLoanTypes(typesData.loanTypes || [])
      setTransactions(transactionsData.transactions || [])
      
      console.log("[v0] ========== FINANCE DATA LOADED ==========")
    } catch (error) {
      console.error("[v0] Error fetching data:", error)
      toast.error("Failed to load finance data")
    } finally {
      setLoading(false)
    }
  }

  const handleDeposit = async () => {
    const amount = Number.parseFloat(depositAmount)
    if (!amount || amount <= 0) {
      toast.error("Please enter a valid amount")
      return
    }

    setProcessing(true)

    try {
      const res = await fetch("/api/member/deposit/initialize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ amount }),
      })

      const data = await res.json()

      if (!res.ok) {
        toast.error(data.error || "Failed to initialize deposit")
        setProcessing(false)
        return
      }

      if (data.authorization_url) {
        window.location.href = data.authorization_url
      }
    } catch (error) {
      toast.error("An error occurred. Please try again.")
      setProcessing(false)
    }
  }

  const handleWithdraw = async () => {
    const amount = Number.parseFloat(withdrawAmount)
    if (!amount || amount <= 0) {
      toast.error("Please enter a valid amount")
      return
    }

    if (amount > (wallet?.balance || 0)) {
      toast.error("Insufficient balance")
      return
    }

    setProcessing(true)

    try {
      const res = await fetch("/api/member/wallet/withdraw", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ 
          amount,
          description: "Wallet withdrawal request"
        }),
      })

      const data = await res.json()

      if (!res.ok) {
        toast.error(data.error || "Failed to withdraw")
        setProcessing(false)
        return
      }

      toast.success("Withdrawal request submitted successfully")
      setWithdrawDialogOpen(false)
      setWithdrawAmount("")
      fetchData()
    } catch (error) {
      toast.error("An error occurred. Please try again.")
    } finally {
      setProcessing(false)
    }
  }

  const validateStep = (step: number): boolean => {
    switch (step) {
      case 1:
        if (!loanForm.loanTypeId || !loanForm.amount || !loanForm.duration) {
          toast.error("Please select loan type, amount, and duration")
          return false
        }
        if (!loanForm.purpose || loanForm.purpose.trim() === "") {
          toast.error("Please provide the purpose for this loan")
          return false
        }
        return true
      case 2:
        if (!loanForm.applicantAddress || !loanForm.employmentStatus) {
          toast.error("Please provide your address and employment status")
          return false
        }
        return true
      case 3:
        if (!loanForm.guarantorName || !loanForm.guarantorPhone) {
          toast.error("Guarantor name and phone are required")
          return false
        }
        return true
      case 4:
        // Bank details no longer required - Paystack DVA is auto-generated
        return true
      default:
        return true
    }
  }

  const handleNextStep = () => {
    if (validateStep(loanStep)) {
      setLoanStep(loanStep + 1)
    }
  }

  const handlePrevStep = () => {
    setLoanStep(loanStep - 1)
  }

  const handleLoanApply = async () => {
    console.log("[v0] ========== LOAN APPLICATION STARTED ==========")
    console.log("[v0] Timestamp:", new Date().toISOString())
    console.log("[v0] Current loan form state:", JSON.stringify(loanForm, null, 2))
    console.log("[v0] Member status:", member?.status)
    console.log("[v0] Member ID:", member?.id)

    // Pre-flight checks
    if (!member) {
      console.error("[v0] ABORT: No member data available")
      toast.error("Session expired. Please log in again.")
      router.push("/member/login")
      return
    }

    if (member.status !== "approved" && member.status !== "active") {
      console.error("[v0] ABORT: Member not approved, status:", member.status)
      toast.error("Your membership is not yet approved. Please contact your cooperative administrator.")
      return
    }

    if (!validateStep(4)) {
      console.log("[v0] ABORT: Step 4 validation failed")
      return
    }

    // Check loan types available
    if (loanTypes.length === 0) {
      console.error("[v0] ABORT: No loan types available")
      toast.error("No loan products available. Please contact your cooperative.")
      return
    }

    setProcessing(true)
    console.log("[v0] Processing set to true, making API request...")
    
    // Show loading toast
    const loadingToast = toast.loading("Submitting your loan application...")

    try {
      const requestBody = JSON.stringify(loanForm)
      console.log("[v0] Request body prepared, length:", requestBody.length)
      console.log("[v0] Making fetch to /api/member/loans/apply")

      const res = await fetch("/api/member/loans/apply", {
        method: "POST",
        headers: { 
          "Content-Type": "application/json",
          "Accept": "application/json"
        },
        credentials: "include",
        body: requestBody,
      })

      console.log("[v0] Fetch completed!")
      console.log("[v0] Response status:", res.status)
      console.log("[v0] Response ok:", res.ok)
      console.log("[v0] Response headers:", {
        contentType: res.headers.get("content-type"),
        contentLength: res.headers.get("content-length"),
      })

      // Dismiss loading toast
      toast.dismiss(loadingToast)

      // Handle different response statuses
      if (res.status === 401) {
        console.error("[v0] 401 Unauthorized - Session expired")
        toast.error("Your session has expired. Please log in again.")
        router.push("/member/login")
        return
      }

      let data
      try {
        const responseText = await res.text()
        console.log("[v0] Raw response text (first 500 chars):", responseText.substring(0, 500))
        
        if (!responseText) {
          console.error("[v0] Empty response from server")
          toast.error("Server returned empty response. Please try again.")
          return
        }
        
        data = JSON.parse(responseText)
        console.log("[v0] Parsed response data:", data)
      } catch (parseError) {
        console.error("[v0] JSON parse error:", parseError)
        toast.error("Invalid response from server. Please try again later.")
        return
      }

      if (!res.ok) {
        console.error("[v0] API error:", res.status, data.error)
        
        // Handle specific error cases
        if (data.bankDetailsRequired) {
          toast.error("Please provide your bank account details for loan disbursement.")
        } else {
          toast.error(data.error || `Application failed (Error ${res.status})`)
        }
        return
      }

      // Success!
      console.log("[v0] SUCCESS! Loan application submitted")
      console.log("[v0] New loan ID:", data.loan?.id)
      
      toast.success("Loan application submitted successfully! Your application is now pending review.", {
        duration: 5000,
      })
      
      setLoanDialogOpen(false)
      setLoanStep(1)
      setLoanForm({
        loanTypeId: "",
        amount: "",
        duration: "",
        purpose: "",
        applicantAddress: "",
        employmentStatus: "",
        employerName: "",
        employerAddress: "",
        monthlyIncome: "",
        guarantorName: "",
        guarantorPhone: "",
        guarantorEmail: "",
        guarantorAddress: "",
        guarantorRelationship: "",
        guarantorOccupation: "",
        bankAccountNumber: "",
        bankAccountName: "",
        bankCode: "",
        additionalNotes: "",
      })
      
      // Refresh data to show new loan
      await fetchData()
      console.log("[v0] Data refreshed after successful submission")
      
    } catch (error) {
      // Dismiss loading toast
      toast.dismiss(loadingToast)
      
      console.error("[v0] ========== EXCEPTION CAUGHT ==========")
      console.error("[v0] Error type:", error instanceof Error ? error.constructor.name : typeof error)
      console.error("[v0] Error message:", error instanceof Error ? error.message : String(error))
      console.error("[v0] Error stack:", error instanceof Error ? error.stack : "N/A")
      
      // Check for network errors
      if (error instanceof TypeError && error.message.includes("fetch")) {
        toast.error("Network error. Please check your internet connection and try again.")
      } else {
        toast.error(`An error occurred: ${error instanceof Error ? error.message : "Unknown error"}`)
      }
    } finally {
      setProcessing(false)
      console.log("[v0] ========== LOAN APPLICATION ENDED ==========")
    }
  }

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency: "NGN",
    }).format(amount || 0)
  }

  const formatDate = (date: string) => {
    return new Date(date).toLocaleDateString("en-NG", {
      year: "numeric",
      month: "short",
      day: "numeric",
    })
  }

  const getStatusBadge = (status: string) => {
    const styles: Record<string, string> = {
      approved: "bg-blue-100 text-blue-700",
      disbursed: "bg-green-100 text-green-700",
      pending: "bg-yellow-100 text-yellow-700",
      rejected: "bg-red-100 text-red-700",
      completed: "bg-gray-100 text-gray-700",
    }
    return <Badge className={styles[status] || "bg-gray-100 text-gray-700"}>{status}</Badge>
  }

  const selectedLoanType = loanTypes.find((lt) => lt.id === loanForm.loanTypeId)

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
  const totalOutstanding = activeLoans.reduce((sum, l) => sum + (l.balance || 0), 0)

  const renderLoanApplicationStep = () => {
    switch (loanStep) {
      case 1:
        return (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Loan Type *</Label>
              <Select
                value={loanForm.loanTypeId}
                onValueChange={(value) => setLoanForm({ ...loanForm, loanTypeId: value })}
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
                  Duration: {selectedLoanType.min_duration_months} - {selectedLoanType.max_duration_months} months
                </p>
              </div>
            )}

            <div className="space-y-2">
              <Label>Loan Amount (NGN) *</Label>
              <Input
                type="number"
                placeholder="Enter loan amount"
                value={loanForm.amount}
                onChange={(e) => setLoanForm({ ...loanForm, amount: e.target.value })}
              />
            </div>

            <div className="space-y-2">
              <Label>Duration (Months) *</Label>
              <Input
                type="number"
                placeholder="Enter duration in months"
                value={loanForm.duration}
                onChange={(e) => setLoanForm({ ...loanForm, duration: e.target.value })}
              />
            </div>

            <div className="space-y-2">
              <Label>Purpose of Loan *</Label>
              <Textarea
                placeholder="What is this loan for? (Required)"
                value={loanForm.purpose}
                onChange={(e) => setLoanForm({ ...loanForm, purpose: e.target.value })}
                required
              />
              {!loanForm.purpose && (
                <p className="text-xs text-red-500">Please provide the purpose for this loan</p>
              )}
            </div>
          </div>
        )

      case 2:
        return (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Current Address *</Label>
              <Textarea
                placeholder="Enter your full address"
                value={loanForm.applicantAddress}
                onChange={(e) => setLoanForm({ ...loanForm, applicantAddress: e.target.value })}
                rows={2}
              />
            </div>

            <div className="space-y-2">
              <Label>Employment Status *</Label>
              <Select
                value={loanForm.employmentStatus}
                onValueChange={(value) => setLoanForm({ ...loanForm, employmentStatus: value })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select employment status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="employed">Employed</SelectItem>
                  <SelectItem value="self-employed">Self-Employed</SelectItem>
                  <SelectItem value="business-owner">Business Owner</SelectItem>
                  <SelectItem value="retired">Retired</SelectItem>
                  <SelectItem value="unemployed">Unemployed</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Employer/Business Name</Label>
              <Input
                placeholder="Enter employer or business name"
                value={loanForm.employerName}
                onChange={(e) => setLoanForm({ ...loanForm, employerName: e.target.value })}
              />
            </div>

            <div className="space-y-2">
              <Label>Employer/Business Address</Label>
              <Textarea
                placeholder="Enter employer or business address"
                value={loanForm.employerAddress}
                onChange={(e) => setLoanForm({ ...loanForm, employerAddress: e.target.value })}
                rows={2}
              />
            </div>

            <div className="space-y-2">
              <Label>Monthly Income (NGN)</Label>
              <Input
                type="number"
                placeholder="Enter your monthly income"
                value={loanForm.monthlyIncome}
                onChange={(e) => setLoanForm({ ...loanForm, monthlyIncome: e.target.value })}
              />
            </div>
          </div>
        )

      case 3:
        return (
          <div className="space-y-4">
            <Alert>
              <AlertTriangle className="h-4 w-4" />
              <AlertTitle>Guarantor Required</AlertTitle>
              <AlertDescription>
                Please provide details of someone who can guarantee this loan application.
              </AlertDescription>
            </Alert>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Guarantor Full Name *</Label>
                <Input
                  placeholder="Full name"
                  value={loanForm.guarantorName}
                  onChange={(e) => setLoanForm({ ...loanForm, guarantorName: e.target.value })}
                />
              </div>

              <div className="space-y-2">
                <Label>Guarantor Phone *</Label>
                <Input
                  placeholder="Phone number"
                  value={loanForm.guarantorPhone}
                  onChange={(e) => setLoanForm({ ...loanForm, guarantorPhone: e.target.value })}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Guarantor Email</Label>
              <Input
                type="email"
                placeholder="Email address"
                value={loanForm.guarantorEmail}
                onChange={(e) => setLoanForm({ ...loanForm, guarantorEmail: e.target.value })}
              />
            </div>

            <div className="space-y-2">
              <Label>Guarantor Address</Label>
              <Textarea
                placeholder="Full address"
                value={loanForm.guarantorAddress}
                onChange={(e) => setLoanForm({ ...loanForm, guarantorAddress: e.target.value })}
                rows={2}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Relationship</Label>
                <Select
                  value={loanForm.guarantorRelationship}
                  onValueChange={(value) => setLoanForm({ ...loanForm, guarantorRelationship: value })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select relationship" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="spouse">Spouse</SelectItem>
                    <SelectItem value="parent">Parent</SelectItem>
                    <SelectItem value="sibling">Sibling</SelectItem>
                    <SelectItem value="colleague">Colleague</SelectItem>
                    <SelectItem value="friend">Friend</SelectItem>
                    <SelectItem value="other">Other</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Guarantor Occupation</Label>
                <Input
                  placeholder="Occupation"
                  value={loanForm.guarantorOccupation}
                  onChange={(e) => setLoanForm({ ...loanForm, guarantorOccupation: e.target.value })}
                />
              </div>
            </div>
          </div>
        )

      case 4:
        return (
          <div className="space-y-4">
            <Alert className="bg-green-50 border-green-200">
              <CheckCircle2 className="h-4 w-4 text-green-600" />
              <AlertTitle className="text-green-800">Automatic Disbursement Account</AlertTitle>
              <AlertDescription className="text-green-700">
                A dedicated virtual account will be automatically generated for your loan disbursement via Paystack. No need to provide bank details.
              </AlertDescription>
            </Alert>

            <div className="space-y-2">
              <Label>Additional Notes (Optional)</Label>
              <Textarea
                placeholder="Any additional information you want to provide"
                value={loanForm.additionalNotes}
                onChange={(e) => setLoanForm({ ...loanForm, additionalNotes: e.target.value })}
                rows={3}
              />
            </div>

            {/* Summary */}
            <Card className="bg-blue-50 border-blue-200">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm text-blue-800">Application Summary</CardTitle>
              </CardHeader>
              <CardContent className="text-sm text-blue-700 space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <p className="text-xs text-blue-600">Loan Type</p>
                    <p className="font-medium">{selectedLoanType?.name || "N/A"}</p>
                  </div>
                  <div>
                    <p className="text-xs text-blue-600">Amount</p>
                    <p className="font-medium">{formatCurrency(Number(loanForm.amount))}</p>
                  </div>
                  <div>
                    <p className="text-xs text-blue-600">Duration</p>
                    <p className="font-medium">{loanForm.duration} months</p>
                  </div>
                  <div>
                    <p className="text-xs text-blue-600">Interest Rate</p>
                    <p className="font-medium">{selectedLoanType?.interest_rate || 0}%</p>
                  </div>
                </div>
                <Separator className="my-2" />
                <div>
                  <p className="text-xs text-blue-600">Guarantor</p>
                  <p className="font-medium">{loanForm.guarantorName} ({loanForm.guarantorPhone})</p>
                </div>
                <div>
                  <p className="text-xs text-blue-600">Disbursement</p>
                  <p className="font-medium">Paystack Virtual Account (Auto-generated)</p>
                </div>
              </CardContent>
            </Card>

            <p className="text-xs text-muted-foreground text-center">
              By submitting this application, you agree to the loan terms and conditions.
            </p>
          </div>
        )

      default:
        return null
    }
  }

  return (
    <div className="min-h-screen bg-background">
      <MemberNav member={member} organization={organization} />

      <main className="container mx-auto px-4 py-6 md:py-8">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold text-foreground md:text-3xl">My Finance</h1>
            <p className="text-sm text-muted-foreground">Manage your savings and loans</p>
          </div>
        </div>

        {/* Balance Card */}
        <Card className="bg-gradient-to-br from-[#000080] to-[#000060] text-white mb-6">
          <CardContent className="p-6">
            <div className="flex items-start justify-between mb-4">
              <div>
                <p className="text-white/80 text-sm mb-1">Total Savings</p>
                <div className="flex items-center gap-2">
                  {showBalance ? (
                    <h2 className="text-3xl font-bold">{formatCurrency(wallet?.balance || 0)}</h2>
                  ) : (
                    <h2 className="text-3xl font-bold">₦ ••••••</h2>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setShowBalance(!showBalance)}
                    className="text-white hover:text-white/80 hover:bg-white/10"
                  >
                    {showBalance ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </Button>
                </div>
              </div>
              <Wallet className="h-12 w-12 text-white/50" />
            </div>

            <div className="grid grid-cols-3 gap-2 mt-6 pt-4 border-t border-white/20">
              <Dialog open={depositDialogOpen} onOpenChange={setDepositDialogOpen}>
                <DialogTrigger asChild>
                  <Button size="sm" className="bg-white text-[#000080] hover:bg-white/90">
                    <ArrowDownToLine className="h-4 w-4 mr-1" />
                    Deposit
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Deposit to Savings</DialogTitle>
                    <DialogDescription>
                      Enter the amount you want to deposit. You'll be redirected to Paystack.
                    </DialogDescription>
                  </DialogHeader>
                  <div className="space-y-4 pt-4">
                    <div className="space-y-2">
                      <Label>Amount (NGN)</Label>
                      <Input
                        type="number"
                        placeholder="Enter amount"
                        value={depositAmount}
                        onChange={(e) => setDepositAmount(e.target.value)}
                        min="100"
                      />
                    </div>
                  </div>
                  <DialogFooter>
                    <Button variant="outline" onClick={() => setDepositDialogOpen(false)} disabled={processing}>
                      Cancel
                    </Button>
                    <Button onClick={handleDeposit} disabled={processing}>
                      {processing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                      Continue to Payment
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>

              <Dialog open={withdrawDialogOpen} onOpenChange={setWithdrawDialogOpen}>
                <DialogTrigger asChild>
                  <Button
                    size="sm"
                    variant="outline"
                    className="bg-transparent border-white text-white hover:bg-white/10"
                  >
                    <ArrowUpFromLine className="h-4 w-4 mr-1" />
                    Withdraw
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Withdraw from Savings</DialogTitle>
                    <DialogDescription>Funds will be sent to your registered bank account.</DialogDescription>
                  </DialogHeader>
                  <div className="space-y-4 pt-4">
                    <div className="bg-muted p-3 rounded-lg text-sm">
                      <p className="font-medium">Available Balance</p>
                      <p className="text-2xl font-bold text-[#000080]">{formatCurrency(wallet?.balance || 0)}</p>
                    </div>
                    <div className="space-y-2">
                      <Label>Amount (NGN)</Label>
                      <Input
                        type="number"
                        placeholder="Enter amount"
                        value={withdrawAmount}
                        onChange={(e) => setWithdrawAmount(e.target.value)}
                        min="100"
                        max={wallet?.balance || 0}
                      />
                    </div>
                  </div>
                  <DialogFooter>
                    <Button variant="outline" onClick={() => setWithdrawDialogOpen(false)} disabled={processing}>
                      Cancel
                    </Button>
                    <Button onClick={handleWithdraw} disabled={processing}>
                      {processing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                      Submit Withdrawal
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>

              <Dialog
                open={loanDialogOpen}
                onOpenChange={(open) => {
                  setLoanDialogOpen(open)
                  if (!open) setLoanStep(1)
                }}
              >
                <DialogTrigger asChild>
                  <Button
                    size="sm"
                    variant="outline"
                    className="bg-transparent border-white text-white hover:bg-white/10"
                  >
                    <Plus className="h-4 w-4 mr-1" />
                    Apply Loan
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-w-lg max-h-[90vh]">
                  <DialogHeader>
                    <DialogTitle>Loan Application</DialogTitle>
                    <DialogDescription>
                      Step {loanStep} of 4:{" "}
                      {loanStep === 1
                        ? "Loan Details"
                        : loanStep === 2
                          ? "Address & Employment"
                          : loanStep === 3
                            ? "Guarantor Information"
                            : "Review & Submit"}
                    </DialogDescription>
                  </DialogHeader>

                  {/* Step indicator */}
                  <div className="flex items-center justify-center gap-2 py-2">
                    {[1, 2, 3, 4].map((step) => (
                      <div key={step} className="flex items-center">
                        <div
                          className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium transition-colors ${
                            loanStep >= step ? "bg-[#000080] text-white" : "bg-muted text-muted-foreground"
                          }`}
                        >
                          {step}
                        </div>
                        {step < 4 && (
                          <div
                            className={`w-8 h-1 mx-1 transition-colors ${
                              loanStep > step ? "bg-[#000080]" : "bg-muted"
                            }`}
                          />
                        )}
                      </div>
                    ))}
                  </div>

                  <ScrollArea className="max-h-[50vh] pr-4">{renderLoanApplicationStep()}</ScrollArea>

                  <DialogFooter className="gap-2 sm:gap-0">
                    {loanStep > 1 && (
                      <Button variant="outline" onClick={handlePrevStep} disabled={processing}>
                        <ChevronLeft className="h-4 w-4 mr-1" />
                        Previous
                      </Button>
                    )}
                    {loanStep < 4 ? (
                      <Button onClick={handleNextStep}>
                        Next
                        <ChevronRight className="h-4 w-4 ml-1" />
                      </Button>
                    ) : (
                      <Button onClick={handleLoanApply} disabled={processing}>
                        {processing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                        Submit Application
                      </Button>
                    )}
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </div>
          </CardContent>
        </Card>

        {/* Tabs for Savings, Loans, and Transactions */}
        <Tabs defaultValue="savings">
          <TabsList className="mb-4">
            <TabsTrigger value="savings" className="flex items-center gap-1">
              <PiggyBank className="h-4 w-4" />
              Savings
            </TabsTrigger>
            <TabsTrigger value="loans">My Loans</TabsTrigger>
            <TabsTrigger value="transactions">Transactions</TabsTrigger>
          </TabsList>

          <TabsContent value="savings">
            <MemberSavings walletBalance={wallet?.balance || 0} onWalletUpdate={fetchData} />
          </TabsContent>

          <TabsContent value="loans">
            <div className="grid gap-4 md:grid-cols-3 mb-6">
              <Card>
                <CardHeader className="pb-2">
                  <CardDescription>Active Loans</CardDescription>
                  <CardTitle className="text-2xl">{activeLoans.length}</CardTitle>
                </CardHeader>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardDescription>Pending Applications</CardDescription>
                  <CardTitle className="text-2xl">{pendingLoans.length}</CardTitle>
                </CardHeader>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardDescription>Total Outstanding</CardDescription>
                  <CardTitle className="text-2xl">{formatCurrency(totalOutstanding)}</CardTitle>
                </CardHeader>
              </Card>
            </div>

            {loans.length === 0 ? (
              <Card>
                <CardContent className="p-8 text-center">
                  <p className="text-muted-foreground mb-4">You haven't applied for any loans yet.</p>
                  <Button onClick={() => setLoanDialogOpen(true)}>Apply for a Loan</Button>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-4">
                {loans.map((loan) => (
                  <Card key={loan.id}>
                    <CardContent className="p-4">
                      <div className="flex items-start justify-between">
                        <div>
                          <p className="font-semibold">{loan.loan_types?.name || "Loan"}</p>
                          <p className="text-sm text-muted-foreground">{formatCurrency(loan.loan_amount)}</p>
                        </div>
                        {getStatusBadge(loan.status)}
                      </div>
                      <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
                        <div>
                          <p className="text-muted-foreground">Duration</p>
                          <p>{loan.duration_months} months</p>
                        </div>
                        <div>
                          <p className="text-muted-foreground">Balance</p>
                          <p>{formatCurrency(loan.balance)}</p>
                        </div>
                        <div>
                          <p className="text-muted-foreground">Applied</p>
                          <p>{formatDate(loan.application_date || loan.created_at)}</p>
                        </div>
                        <div>
                          <p className="text-muted-foreground">Monthly Payment</p>
                          <p>{formatCurrency(loan.monthly_payment)}</p>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="transactions">
            {transactions.length === 0 ? (
              <Card>
                <CardContent className="p-8 text-center">
                  <p className="text-muted-foreground">No transactions yet.</p>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-2">
                {transactions.map((tx) => (
                  <Card key={tx.id}>
                    <CardContent className="p-4 flex items-center justify-between">
                      <div>
                        <p className="font-medium capitalize">{tx.transaction_type?.replace(/_/g, " ")}</p>
                        <p className="text-sm text-muted-foreground">{formatDate(tx.created_at)}</p>
                      </div>
                      <div className="text-right">
                        <p
                          className={`font-semibold ${tx.transaction_type?.includes("deposit") || tx.transaction_type?.includes("credit") ? "text-green-600" : "text-red-600"}`}
                        >
                          {tx.transaction_type?.includes("deposit") || tx.transaction_type?.includes("credit")
                            ? "+"
                            : "-"}
                          {formatCurrency(tx.amount)}
                        </p>
                        <Badge variant="outline" className="text-xs">
                          {tx.status}
                        </Badge>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </main>
    </div>
  )
}
