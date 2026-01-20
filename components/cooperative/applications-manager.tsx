"use client"

import { useState } from "react"
import { Card } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { useToast } from "@/hooks/use-toast"
import {
  CheckCircle2,
  XCircle,
  Clock,
  Banknote,
  FileText,
  AlertCircle,
  User,
  CreditCard,
  Copy,
  ArrowRight,
  ArrowLeft,
  AlertTriangle,
} from "lucide-react"
import { Separator } from "@/components/ui/separator"

type Loan = {
  id: string
  loan_amount: number
  interest_rate: number
  duration_months: number
  purpose: string | null
  status: string
  rejection_reason: string | null
  created_at: string
  // Paystack DVA fields
  paystack_account_number?: string | null
  paystack_account_name?: string | null
  paystack_bank_name?: string | null
  paystack_customer_code?: string | null
  members: {
    full_name: string
    member_id: string
    email: string
    phone?: string
    address?: string
    occupation?: string
    bank_account_number?: string
    bank_account_name?: string
    bank_code?: string
  } | null
  loan_types: {
    name: string
  } | null
}

type ServiceApplication = {
  id: string
  notes: string | null
  status: string
  rejection_reason: string | null
  created_at: string
  members: {
    full_name: string
    member_id: string
    email: string
  } | null
  cooperative_services: {
    service_name: string
  } | null
}

type ApplicationsManagerProps = {
  organizationId: string
  initialLoans: Loan[]
  initialServices: ServiceApplication[]
}

export function ApplicationsManager({ organizationId, initialLoans, initialServices }: ApplicationsManagerProps) {
  const [loans, setLoans] = useState<Loan[]>(initialLoans || [])
  const [services, setServices] = useState<ServiceApplication[]>(initialServices || [])
  const [selectedItem, setSelectedItem] = useState<Loan | ServiceApplication | null>(null)
  const [isReviewDialogOpen, setIsReviewDialogOpen] = useState(false)
  const [reviewAction, setReviewAction] = useState<"approve" | "reject">("approve")
  const [notes, setNotes] = useState("")
  const [loading, setLoading] = useState(false)
  const [itemType, setItemType] = useState<"loan" | "service">("loan")

  const [approvalStep, setApprovalStep] = useState<1 | 2 | 3>(1)
  const [copiedField, setCopiedField] = useState<string | null>(null)

  const { toast } = useToast()

  const handleReview = (item: Loan | ServiceApplication, action: "approve" | "reject", type: "loan" | "service") => {
    setSelectedItem(item)
    setReviewAction(action)
    setItemType(type)
    setNotes("")
    setApprovalStep(1)
    setIsReviewDialogOpen(true)
  }

  const handleDisburse = async (loan: Loan) => {
    console.log("[v0] ========== DISBURSE LOAN START ==========")
    console.log("[v0] Loan ID:", loan.id)
    console.log("[v0] Amount:", loan.loan_amount)

    if (!confirm(`Are you sure you want to disburse ₦${loan.loan_amount?.toLocaleString()} to ${loan.members?.full_name || "this member"}?`)) {
      console.log("[v0] Disbursement cancelled by user")
      return
    }

    setLoading(true)
    try {
      const endpoint = `/api/loans/${loan.id}/disburse`
      console.log("[v0] Calling disburse endpoint:", endpoint)

      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({}),
      })

      console.log("[v0] Disburse response status:", response.status)
      const data = await response.json()
      console.log("[v0] Disburse response data:", data)

      if (!response.ok) {
        throw new Error(data.error || "Failed to disburse loan")
      }

      // Update local state
      setLoans(
        loans.map((l) =>
          l.id === loan.id ? { ...l, status: "disbursed" } : l,
        ),
      )

      toast({
        title: "Success",
        description: "Loan disbursed successfully! Funds have been credited to the member's wallet.",
      })
      console.log("[v0] ========== DISBURSE LOAN END (SUCCESS) ==========")
    } catch (error) {
      console.error("[v0] ========== DISBURSE LOAN ERROR ==========")
      console.error("[v0] Error:", error)
      toast({
        title: "Disbursement Failed",
        description: error instanceof Error ? error.message : "Failed to disburse loan",
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }

  const copyToClipboard = async (text: string, fieldName: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedField(fieldName)
      toast({
        title: "Copied!",
        description: `${fieldName} copied to clipboard`,
      })
      setTimeout(() => setCopiedField(null), 2000)
    } catch (err) {
      toast({
        title: "Copy Failed",
        description: "Please copy manually",
        variant: "destructive",
      })
    }
  }

  const hasBankDetails = (loan: Loan) => {
    return loan.members?.bank_account_number && loan.members?.bank_account_name && loan.members?.bank_code
  }

  const submitReview = async () => {
    if (!selectedItem) {
      console.log("[v0] submitReview called but no item selected")
      return
    }

    console.log("[v0] ========== SUBMIT REVIEW START ==========")
    console.log("[v0] Item ID:", selectedItem.id)
    console.log("[v0] Item type:", itemType)
    console.log("[v0] Action:", reviewAction)

    setLoading(true)
    try {
      const endpoint =
        itemType === "loan" ? `/api/loans/${selectedItem.id}/${reviewAction}` : "/api/cooperative/review-application"

      const body =
        itemType === "loan"
          ? { rejection_reason: notes, remarks: notes }
          : {
              applicationId: selectedItem.id,
              organizationId,
              status: reviewAction === "approve" ? "approved" : "rejected",
              adminNotes: notes,
            }

      console.log("[v0] Calling endpoint:", endpoint)
      console.log("[v0] Request body:", body)

      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(body),
      })

      console.log("[v0] Response status:", response.status)
      const data = await response.json()
      console.log("[v0] Response data:", data)

      if (!response.ok) {
        console.error("[v0] API returned error:", data.error)
        throw new Error(data.error || `Failed to ${reviewAction} application`)
      }

      console.log("[v0] Review successful, updating local state...")
      
      if (itemType === "loan") {
        setLoans(
          loans.map((l) =>
            l.id === selectedItem.id ? { ...l, status: reviewAction === "approve" ? "approved" : "rejected" } : l,
          ),
        )
      } else {
        setServices(
          services.map((s) =>
            s.id === selectedItem.id ? { ...s, status: reviewAction === "approve" ? "approved" : "rejected" } : s,
          ),
        )
      }

      toast({
        title: "Success",
        description: `Application ${reviewAction}d successfully`,
      })

      console.log("[v0] ========== SUBMIT REVIEW END (SUCCESS) ==========")
      setIsReviewDialogOpen(false)
    } catch (error) {
      console.error("[v0] ========== SUBMIT REVIEW ERROR ==========")
      console.error("[v0] Error:", error)
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to review application",
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }

  const formatCurrency = (amount: number | undefined | null) => {
    if (amount === undefined || amount === null) return "N/A"
    return new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" }).format(amount)
  }

  const getBankName = (code: string | undefined) => {
    const banks: Record<string, string> = {
      "044": "Access Bank",
      "023": "Citibank",
      "063": "Diamond Bank",
      "050": "Ecobank",
      "084": "Enterprise Bank",
      "070": "Fidelity Bank",
      "011": "First Bank",
      "214": "First City Monument Bank",
      "058": "GTBank",
      "030": "Heritage Bank",
      "301": "Jaiz Bank",
      "082": "Keystone Bank",
      "014": "Mainstreet Bank",
      "076": "Polaris Bank",
      "039": "Stanbic IBTC Bank",
      "232": "Sterling Bank",
      "032": "Union Bank",
      "033": "United Bank for Africa",
      "215": "Unity Bank",
      "035": "Wema Bank",
      "057": "Zenith Bank",
      "101": "Providus Bank",
      "100": "Suntrust Bank",
      "999992": "Opay",
      "999991": "PalmPay",
      "999993": "Kuda Bank",
    }
    return code ? banks[code] || `Bank (${code})` : "Unknown Bank"
  }

  const safeLoans = Array.isArray(loans) ? loans : []
  const safeServices = Array.isArray(services) ? services : []

  const pendingLoans = safeLoans.filter((l) => l.status === "pending")
  const pendingServices = safeServices.filter((s) => s.status === "pending")
  const approvedLoans = safeLoans.filter((l) => l.status === "approved" || l.status === "disbursed")
  const approvedServices = safeServices.filter((s) => s.status === "approved")
  const rejectedLoans = safeLoans.filter((l) => l.status === "rejected")
  const rejectedServices = safeServices.filter((s) => s.status === "rejected")

  const LoanCard = ({ loan }: { loan: Loan }) => {
    const memberName = loan.members?.full_name || "Unknown Member"
    const memberId = loan.members?.member_id || "N/A"
    const loanTypeName = loan.loan_types?.name || "General Loan"
    const hasBank = hasBankDetails(loan)

    return (
      <Card className="p-6">
        <div className="flex items-start justify-between mb-4">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <Banknote className="w-4 h-4 text-blue-600" />
              <h3 className="font-semibold text-lg">Loan Application</h3>
            </div>
            <p className="text-sm font-medium">{loanTypeName}</p>
            <p className="text-sm text-muted-foreground">
              {memberName} ({memberId})
            </p>
          </div>
          <div className="flex flex-col items-end gap-1">
            <Badge
              variant={
                loan.status === "approved" || loan.status === "disbursed"
                  ? "default"
                  : loan.status === "rejected"
                    ? "destructive"
                    : "secondary"
              }
            >
              {loan.status}
            </Badge>
            {loan.status === "pending" && (
              <Badge variant={loan.paystack_account_number ? "default" : hasBank ? "outline" : "secondary"} className="text-xs">
                {loan.paystack_account_number ? "Paystack DVA Ready" : hasBank ? "Manual Bank Details" : "DVA Pending"}
              </Badge>
            )}
          </div>
        </div>

        <div className="space-y-2 mb-4">
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">Requested Amount:</span>
            <span className="font-semibold">{formatCurrency(loan.loan_amount)}</span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">Interest Rate:</span>
            <span>{loan.interest_rate || 0}%</span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">Duration:</span>
            <span>{loan.duration_months || 0} months</span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">Applied On:</span>
            <span>{loan.created_at ? new Date(loan.created_at).toLocaleDateString() : "N/A"}</span>
          </div>
          {loan.paystack_account_number && (
            <div className="bg-green-50 border border-green-200 rounded-lg p-3">
              <p className="text-xs text-green-700 font-medium mb-1">Paystack Disbursement Account</p>
              <p className="text-sm font-mono font-semibold text-green-800">{loan.paystack_account_number}</p>
              <p className="text-xs text-green-600">{loan.paystack_account_name} - {loan.paystack_bank_name}</p>
            </div>
          )}
          {loan.purpose && (
            <div>
              <p className="text-sm text-muted-foreground mb-1">Purpose:</p>
              <p className="text-sm">{loan.purpose}</p>
            </div>
          )}
          {loan.rejection_reason && (
            <div>
              <p className="text-sm text-muted-foreground mb-1">Rejection Reason:</p>
              <p className="text-sm text-red-600">{loan.rejection_reason}</p>
            </div>
          )}
        </div>

        {loan.status === "pending" && (
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => handleReview(loan, "reject", "loan")} className="flex-1">
              <XCircle className="w-4 h-4 mr-1" />
              Reject
            </Button>
            <Button size="sm" onClick={() => handleReview(loan, "approve", "loan")} className="flex-1">
              <CheckCircle2 className="w-4 h-4 mr-1" />
              Approve
            </Button>
          </div>
        )}
        
        {loan.status === "approved" && (
          <div className="flex gap-2">
            <Button 
              size="sm" 
              onClick={() => handleDisburse(loan)}
              className="flex-1 bg-green-600 hover:bg-green-700"
            >
              <Banknote className="w-4 h-4 mr-1" />
              Disburse Funds
            </Button>
          </div>
        )}
      </Card>
    )
  }

  const ServiceCard = ({ service }: { service: ServiceApplication }) => {
    const memberName = service.members?.full_name || "Unknown Member"
    const memberId = service.members?.member_id || "N/A"
    const serviceName = service.cooperative_services?.service_name || "Service"

    return (
      <Card className="p-6">
        <div className="flex items-start justify-between mb-4">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <FileText className="w-4 h-4 text-purple-600" />
              <h3 className="font-semibold text-lg">Service Application</h3>
            </div>
            <p className="text-sm font-medium">{serviceName}</p>
            <p className="text-sm text-muted-foreground">
              {memberName} ({memberId})
            </p>
          </div>
          <Badge
            variant={
              service.status === "approved" ? "default" : service.status === "rejected" ? "destructive" : "secondary"
            }
          >
            {service.status}
          </Badge>
        </div>

        <div className="space-y-2 mb-4">
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">Applied On:</span>
            <span>{service.created_at ? new Date(service.created_at).toLocaleDateString() : "N/A"}</span>
          </div>
          {service.notes && (
            <div>
              <p className="text-sm text-muted-foreground mb-1">Notes:</p>
              <p className="text-sm">{service.notes}</p>
            </div>
          )}
          {service.rejection_reason && (
            <div>
              <p className="text-sm text-muted-foreground mb-1">Rejection Reason:</p>
              <p className="text-sm text-red-600">{service.rejection_reason}</p>
            </div>
          )}
        </div>

        {service.status === "pending" && (
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleReview(service, "reject", "service")}
              className="flex-1"
            >
              <XCircle className="w-4 h-4 mr-1" />
              Reject
            </Button>
            <Button size="sm" onClick={() => handleReview(service, "approve", "service")} className="flex-1">
              <CheckCircle2 className="w-4 h-4 mr-1" />
              Approve
            </Button>
          </div>
        )}
      </Card>
    )
  }

  const renderApprovalDialogContent = () => {
    if (!selectedItem || itemType !== "loan") {
      // Service application - single step
      return (
        <div className="space-y-4">
          <div>
            <Label>{reviewAction === "approve" ? "Admin Notes (optional)" : "Rejection Reason"}</Label>
            <Textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={`Add notes about this ${reviewAction}...`}
              rows={4}
            />
          </div>
        </div>
      )
    }

    const loan = selectedItem as Loan
    const hasBank = hasBankDetails(loan)

    if (reviewAction === "reject") {
      // Rejection - single step
      return (
        <div className="space-y-4">
          <div>
            <Label>Rejection Reason</Label>
            <Textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Provide reason for rejection..."
              rows={4}
            />
          </div>
        </div>
      )
    }

    // Multi-step loan approval
    return (
      <div className="space-y-4">
        {/* Step indicator */}
        <div className="flex items-center justify-center gap-2 mb-6">
          {[1, 2, 3].map((step) => (
            <div key={step} className="flex items-center">
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium ${
                  approvalStep >= step ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
                }`}
              >
                {step}
              </div>
              {step < 3 && <div className={`w-12 h-1 mx-1 ${approvalStep > step ? "bg-primary" : "bg-muted"}`} />}
            </div>
          ))}
        </div>

        {/* Step 1: Applicant Details */}
        {approvalStep === 1 && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-lg font-semibold">
              <User className="w-5 h-5" />
              <span>Applicant Details</span>
            </div>
            <Card className="p-4 space-y-3">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-sm text-muted-foreground">Full Name</p>
                  <p className="font-medium">{loan.members?.full_name || "N/A"}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Member ID</p>
                  <p className="font-medium">{loan.members?.member_id || "N/A"}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Email</p>
                  <p className="font-medium">{loan.members?.email || "N/A"}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Phone</p>
                  <p className="font-medium">{loan.members?.phone || "N/A"}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Occupation</p>
                  <p className="font-medium">{loan.members?.occupation || "N/A"}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Address</p>
                  <p className="font-medium">{loan.members?.address || "N/A"}</p>
                </div>
              </div>
              <Separator />
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-sm text-muted-foreground">Loan Type</p>
                  <p className="font-medium">{loan.loan_types?.name || "General Loan"}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Amount Requested</p>
                  <p className="font-semibold text-lg">{formatCurrency(loan.loan_amount)}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Interest Rate</p>
                  <p className="font-medium">{loan.interest_rate || 0}%</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Duration</p>
                  <p className="font-medium">{loan.duration_months || 0} months</p>
                </div>
              </div>
              {loan.purpose && (
                <>
                  <Separator />
                  <div>
                    <p className="text-sm text-muted-foreground">Purpose</p>
                    <p className="font-medium">{loan.purpose}</p>
                  </div>
                </>
              )}
            </Card>
          </div>
        )}

        {/* Step 2: Bank Account Details */}
        {approvalStep === 2 && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-lg font-semibold">
              <CreditCard className="w-5 h-5" />
              <span>Disbursement Account</span>
            </div>

            {hasBank ? (
              <Card className="p-4 space-y-4">
                <div className="bg-green-50 dark:bg-green-950 border border-green-200 dark:border-green-800 rounded-lg p-3 flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-green-600" />
                  <span className="text-sm text-green-700 dark:text-green-300">Bank details provided by member</span>
                </div>

                <div className="space-y-3">
                  <div>
                    <p className="text-sm text-muted-foreground">Account Name</p>
                    <p className="font-medium text-lg">{loan.members?.bank_account_name}</p>
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">Account Number</p>
                    <p className="font-mono font-semibold text-xl">{loan.members?.bank_account_number}</p>
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">Bank</p>
                    <p className="font-medium">{getBankName(loan.members?.bank_code)}</p>
                  </div>
                </div>
              </Card>
            ) : (
              <Card className="p-6 text-center">
                <AlertTriangle className="w-12 h-12 mx-auto text-amber-500 mb-4" />
                <h3 className="font-semibold text-lg mb-2">No Bank Details Provided</h3>
                <p className="text-muted-foreground mb-4">
                  This member has not provided their bank account details. You can still approve the loan, but you will
                  need to contact the member directly for disbursement information.
                </p>
                <div className="text-sm text-muted-foreground">
                  <p>
                    Member Email: <span className="font-medium">{loan.members?.email || "N/A"}</span>
                  </p>
                  <p>
                    Member Phone: <span className="font-medium">{loan.members?.phone || "N/A"}</span>
                  </p>
                </div>
              </Card>
            )}
          </div>
        )}

        {/* Step 3: Copy & Disburse */}
        {approvalStep === 3 && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-lg font-semibold">
              <Copy className="w-5 h-5" />
              <span>Copy Details & Disburse</span>
            </div>

            {hasBank ? (
              <Card className="p-4 space-y-4">
                <p className="text-sm text-muted-foreground">
                  Click to copy each field for manual bank transfer from your cooperative wallet:
                </p>

                <div className="space-y-3">
                  <div
                    className="flex items-center justify-between p-3 bg-muted rounded-lg cursor-pointer hover:bg-muted/80 transition-colors"
                    onClick={() => copyToClipboard(loan.members?.bank_account_name || "", "Account Name")}
                  >
                    <div>
                      <p className="text-xs text-muted-foreground">Account Name</p>
                      <p className="font-medium">{loan.members?.bank_account_name}</p>
                    </div>
                    <Button variant="ghost" size="sm">
                      {copiedField === "Account Name" ? (
                        <CheckCircle2 className="w-4 h-4 text-green-600" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                    </Button>
                  </div>

                  <div
                    className="flex items-center justify-between p-3 bg-muted rounded-lg cursor-pointer hover:bg-muted/80 transition-colors"
                    onClick={() => copyToClipboard(loan.members?.bank_account_number || "", "Account Number")}
                  >
                    <div>
                      <p className="text-xs text-muted-foreground">Account Number</p>
                      <p className="font-mono font-semibold text-lg">{loan.members?.bank_account_number}</p>
                    </div>
                    <Button variant="ghost" size="sm">
                      {copiedField === "Account Number" ? (
                        <CheckCircle2 className="w-4 h-4 text-green-600" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                    </Button>
                  </div>

                  <div
                    className="flex items-center justify-between p-3 bg-muted rounded-lg cursor-pointer hover:bg-muted/80 transition-colors"
                    onClick={() => copyToClipboard(getBankName(loan.members?.bank_code), "Bank Name")}
                  >
                    <div>
                      <p className="text-xs text-muted-foreground">Bank</p>
                      <p className="font-medium">{getBankName(loan.members?.bank_code)}</p>
                    </div>
                    <Button variant="ghost" size="sm">
                      {copiedField === "Bank Name" ? (
                        <CheckCircle2 className="w-4 h-4 text-green-600" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                    </Button>
                  </div>

                  <div
                    className="flex items-center justify-between p-3 bg-primary/10 rounded-lg cursor-pointer hover:bg-primary/20 transition-colors"
                    onClick={() => copyToClipboard(loan.loan_amount?.toString() || "", "Amount")}
                  >
                    <div>
                      <p className="text-xs text-muted-foreground">Amount to Disburse</p>
                      <p className="font-semibold text-xl">{formatCurrency(loan.loan_amount)}</p>
                    </div>
                    <Button variant="ghost" size="sm">
                      {copiedField === "Amount" ? (
                        <CheckCircle2 className="w-4 h-4 text-green-600" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                    </Button>
                  </div>
                </div>

                <Separator />

                <div>
                  <Label>Admin Notes (optional)</Label>
                  <Textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Add any notes about this disbursement..."
                    rows={2}
                    className="mt-2"
                  />
                </div>
              </Card>
            ) : (
              <Card className="p-4 space-y-4">
                <div className="bg-amber-50 dark:bg-amber-950 border border-amber-200 dark:border-amber-800 rounded-lg p-3">
                  <p className="text-sm text-amber-700 dark:text-amber-300">
                    No bank details available. Please contact the member directly for disbursement.
                  </p>
                </div>

                <div>
                  <Label>Admin Notes (optional)</Label>
                  <Textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Add any notes about this approval..."
                    rows={3}
                    className="mt-2"
                  />
                </div>
              </Card>
            )}
          </div>
        )}
      </div>
    )
  }

  const renderDialogFooter = () => {
    if (itemType !== "loan" || reviewAction === "reject") {
      return (
        <DialogFooter>
          <Button variant="outline" onClick={() => setIsReviewDialogOpen(false)}>
            Cancel
          </Button>
          <Button
            onClick={submitReview}
            disabled={loading}
            variant={reviewAction === "reject" ? "destructive" : "default"}
          >
            {loading ? "Processing..." : reviewAction === "approve" ? "Approve" : "Reject"}
          </Button>
        </DialogFooter>
      )
    }

    // Multi-step loan approval
    return (
      <DialogFooter className="flex justify-between sm:justify-between">
        <div>
          {approvalStep > 1 && (
            <Button variant="outline" onClick={() => setApprovalStep((prev) => (prev - 1) as 1 | 2 | 3)}>
              <ArrowLeft className="w-4 h-4 mr-1" />
              Back
            </Button>
          )}
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setIsReviewDialogOpen(false)}>
            Cancel
          </Button>
          {approvalStep < 3 ? (
            <Button onClick={() => setApprovalStep((prev) => (prev + 1) as 1 | 2 | 3)}>
              Next
              <ArrowRight className="w-4 h-4 ml-1" />
            </Button>
          ) : (
            <Button onClick={submitReview} disabled={loading}>
              {loading ? "Processing..." : "Approve Loan"}
            </Button>
          )}
        </div>
      </DialogFooter>
    )
  }

  if (safeLoans.length === 0 && safeServices.length === 0) {
    return (
      <Card className="p-12 text-center">
        <AlertCircle className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
        <h3 className="text-lg font-semibold mb-2">No Applications Yet</h3>
        <p className="text-muted-foreground">
          When members submit loan or service applications, they will appear here for review.
        </p>
      </Card>
    )
  }

  return (
    <>
      <Tabs defaultValue="pending">
        <TabsList>
          <TabsTrigger value="pending">
            Pending{" "}
            {pendingLoans.length + pendingServices.length > 0 && `(${pendingLoans.length + pendingServices.length})`}
          </TabsTrigger>
          <TabsTrigger value="approved">Approved ({approvedLoans.length + approvedServices.length})</TabsTrigger>
          <TabsTrigger value="rejected">Rejected ({rejectedLoans.length + rejectedServices.length})</TabsTrigger>
          <TabsTrigger value="all">All ({safeLoans.length + safeServices.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="pending" className="mt-6">
          {pendingLoans.length === 0 && pendingServices.length === 0 ? (
            <Card className="p-12 text-center">
              <Clock className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
              <p className="text-muted-foreground">No pending applications</p>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {pendingLoans.map((loan) => (
                <LoanCard key={loan.id} loan={loan} />
              ))}
              {pendingServices.map((service) => (
                <ServiceCard key={service.id} service={service} />
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="approved" className="mt-6">
          {approvedLoans.length === 0 && approvedServices.length === 0 ? (
            <Card className="p-12 text-center">
              <CheckCircle2 className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
              <p className="text-muted-foreground">No approved applications</p>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {approvedLoans.map((loan) => (
                <LoanCard key={loan.id} loan={loan} />
              ))}
              {approvedServices.map((service) => (
                <ServiceCard key={service.id} service={service} />
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="rejected" className="mt-6">
          {rejectedLoans.length === 0 && rejectedServices.length === 0 ? (
            <Card className="p-12 text-center">
              <XCircle className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
              <p className="text-muted-foreground">No rejected applications</p>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {rejectedLoans.map((loan) => (
                <LoanCard key={loan.id} loan={loan} />
              ))}
              {rejectedServices.map((service) => (
                <ServiceCard key={service.id} service={service} />
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="all" className="mt-6">
          {safeLoans.length === 0 && safeServices.length === 0 ? (
            <Card className="p-12 text-center">
              <AlertCircle className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
              <p className="text-muted-foreground">No applications found</p>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {safeLoans.map((loan) => (
                <LoanCard key={loan.id} loan={loan} />
              ))}
              {safeServices.map((service) => (
                <ServiceCard key={service.id} service={service} />
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      <Dialog open={isReviewDialogOpen} onOpenChange={setIsReviewDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {reviewAction === "approve"
                ? itemType === "loan"
                  ? `Approve Loan - Step ${approvalStep} of 3`
                  : "Approve Service Application"
                : `Reject ${itemType === "loan" ? "Loan" : "Service"} Application`}
            </DialogTitle>
            <DialogDescription>
              {reviewAction === "approve" && itemType === "loan"
                ? approvalStep === 1
                  ? "Review the applicant's details before proceeding"
                  : approvalStep === 2
                    ? "Review the disbursement account information"
                    : "Copy account details for manual disbursement"
                : reviewAction === "approve"
                  ? "Approve this service application"
                  : "Provide a reason for rejection"}
            </DialogDescription>
          </DialogHeader>

          {renderApprovalDialogContent()}
          {renderDialogFooter()}
        </DialogContent>
      </Dialog>
    </>
  )
}
