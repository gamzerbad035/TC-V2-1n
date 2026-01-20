"use client"

import { useState, useEffect, useCallback } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { ArrowDownLeft, ArrowUpRight, Send, Loader2, AlertCircle, CheckCircle, Plus, ChevronRight } from "lucide-react"
import { useRouter } from "next/navigation"
import { PaystackButton } from "@/components/paystack-button"

interface WalletActionsProps {
  organizationId: string
  walletBalance: number
}

interface Bank {
  name: string
  code: string
}

function WalletActions({ organizationId, walletBalance }: WalletActionsProps) {
  const router = useRouter()
  const [isWithdrawing, setIsWithdrawing] = useState(false)
  const [isTransferring, setIsTransferring] = useState(false)
  const [isVerifyingAccount, setIsVerifyingAccount] = useState(false)
  const [depositAmount, setDepositAmount] = useState("")
  const [withdrawAmount, setWithdrawAmount] = useState("")
  const [transferAmount, setTransferAmount] = useState("")
  const [selectedMember, setSelectedMember] = useState("")
  const [description, setDescription] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [depositOpen, setDepositOpen] = useState(false)
  const [withdrawOpen, setWithdrawOpen] = useState(false)
  const [transferOpen, setTransferOpen] = useState(false)
  const [adminInfo, setAdminInfo] = useState<{ id: string; name: string; email: string } | null>(null)
  const [paystackKey, setPaystackKey] = useState<string | null>(null)
  const [members, setMembers] = useState<Array<{ id: string; full_name: string; member_id: string }>>([])
  const [banks, setBanks] = useState<Bank[]>([])
  const [selectedBank, setSelectedBank] = useState("")
  const [accountNumber, setAccountNumber] = useState("")
  const [accountName, setAccountName] = useState("")

  useEffect(() => {
    loadAdminInfo()
    loadPaystackKey()
    loadMembers()
    loadBanks()
  }, [organizationId])

  const loadAdminInfo = async () => {
    try {
      const res = await fetch("/api/cooperative/admin-info")
      const data = await res.json()
      if (data.admin) {
        setAdminInfo({
          id: data.admin.id,
          name: data.admin.full_name,
          email: data.admin.email || `admin-${organizationId}@trustcoop.com`,
        })
      }
    } catch (error) {
      console.error("[v0] Failed to load admin info:", error)
    }
  }

  const loadPaystackKey = async () => {
    try {
      const res = await fetch(`/api/cooperative/settings/paystack?organizationId=${organizationId}`)
      const data = await res.json()
      if (data.publicKey) {
        setPaystackKey(data.publicKey)
      }
    } catch (error) {
      console.error("[v0] Failed to load Paystack key:", error)
    }
  }

  const loadMembers = async () => {
    try {
      const res = await fetch(`/api/cooperative/members?organizationId=${organizationId}`)
      const data = await res.json()
      if (data.members) {
        setMembers(data.members)
      }
    } catch (error) {
      console.error("[v0] Failed to load members:", error)
    }
  }

  const loadBanks = async () => {
    try {
      const res = await fetch("/api/banks/list")
      const data = await res.json()
      if (data.banks) {
        setBanks(data.banks)
      }
    } catch (error) {
      console.error("[v0] Failed to load banks:", error)
    }
  }

  const verifyAccount = async () => {
    if (!accountNumber || !selectedBank) {
      setError("Please enter account number and select bank")
      return
    }

    setIsVerifyingAccount(true)
    setError(null)
    setAccountName("")

    try {
      const res = await fetch("/api/banks/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accountNumber,
          bankCode: selectedBank,
          organizationId,
        }),
      })

      const data = await res.json()

      if (!res.ok) {
        throw new Error(data.error || "Failed to verify account")
      }

      setAccountName(data.accountName)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to verify account")
    } finally {
      setIsVerifyingAccount(false)
    }
  }

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency: "NGN",
    }).format(amount)
  }

  const handlePaystackSuccess = useCallback(
    async (reference: string) => {
      console.log("[v0] Payment successful, verifying:", reference)
      const amount = Number.parseFloat(depositAmount)

      try {
        const verifyRes = await fetch("/api/cooperative/wallet/verify-deposit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            reference,
            organizationId,
            amount,
          }),
        })

        const data = await verifyRes.json()

        if (!verifyRes.ok) {
          throw new Error(data.error || "Failed to verify payment")
        }

        setSuccess(`Successfully deposited ${formatCurrency(amount)}`)
        setDepositAmount("")
        setDepositOpen(false)
        router.refresh()
      } catch (err) {
        console.error("[v0] Payment verification failed:", err)
        setError(err instanceof Error ? err.message : "Payment verification failed")
      }
    },
    [organizationId, depositAmount, router],
  )

  const handlePaystackClose = useCallback(() => {
    console.log("[v0] Payment popup closed")
  }, [])

  const handleWithdraw = async () => {
    setIsWithdrawing(true)
    setError(null)
    setSuccess(null)

    try {
      const amount = Number.parseFloat(withdrawAmount)
      if (isNaN(amount) || amount <= 0) {
        throw new Error("Please enter a valid amount")
      }

      if (amount > walletBalance) {
        throw new Error("Insufficient balance")
      }

      if (!selectedBank || !accountNumber || !accountName) {
        throw new Error("Please complete bank details and verify account")
      }

      const response = await fetch("/api/cooperative/wallet/withdraw", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationId,
          amount,
          description: description || "Cooperative fund withdrawal",
          adminId: adminInfo?.id,
          adminName: adminInfo?.name,
          bankCode: selectedBank,
          accountNumber,
          accountName,
        }),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || "Failed to withdraw")
      }

      setSuccess(`Successfully initiated withdrawal of ${formatCurrency(amount)} to ${accountName}`)
      setWithdrawAmount("")
      setDescription("")
      setSelectedBank("")
      setAccountNumber("")
      setAccountName("")
      setWithdrawOpen(false)
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to withdraw")
    } finally {
      setIsWithdrawing(false)
    }
  }

  const handleTransfer = async () => {
    setIsTransferring(true)
    setError(null)
    setSuccess(null)

    try {
      const amount = Number.parseFloat(transferAmount)
      if (isNaN(amount) || amount <= 0) {
        throw new Error("Please enter a valid amount")
      }

      if (amount > walletBalance) {
        throw new Error("Insufficient balance")
      }

      if (!selectedMember) {
        throw new Error("Please select a member")
      }

      const response = await fetch("/api/cooperative/wallet/transfer-to-member", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationId,
          memberId: selectedMember,
          amount,
          description: description || "Fund transfer from cooperative",
          adminId: adminInfo?.id,
          adminName: adminInfo?.name,
        }),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || "Failed to transfer")
      }

      setSuccess(`Successfully transferred ${formatCurrency(amount)}`)
      setTransferAmount("")
      setSelectedMember("")
      setDescription("")
      setTransferOpen(false)
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to transfer")
    } finally {
      setIsTransferring(false)
    }
  }

  const resetState = () => {
    setError(null)
    setSuccess(null)
  }

  const depositAmountValue = Number.parseFloat(depositAmount) || 0
  const isValidDeposit = depositAmountValue >= 100

  return (
    <div className="space-y-4">
      {success && (
        <Alert className="border-blue-200 bg-blue-50">
          <CheckCircle className="h-4 w-4 text-blue-600" />
          <AlertDescription className="text-blue-800">{success}</AlertDescription>
        </Alert>
      )}

      <div className="grid gap-4 md:grid-cols-3">
        {/* Fund Wallet Card */}
        <Dialog
          open={depositOpen}
          onOpenChange={(open) => {
            setDepositOpen(open)
            resetState()
          }}
        >
          <DialogTrigger asChild>
            <div className="group relative cursor-pointer overflow-hidden rounded-xl border border-blue-200 bg-gradient-to-br from-blue-50 to-indigo-50 p-6 transition-all hover:shadow-lg hover:shadow-blue-100">
              <div className="absolute right-4 top-4 rounded-full bg-blue-100 p-3 transition-transform group-hover:scale-110">
                <ArrowDownLeft className="h-6 w-6 text-blue-600" />
              </div>
              <div className="space-y-2">
                <h3 className="text-lg font-semibold text-gray-900">Fund Wallet</h3>
                <p className="text-sm text-gray-600">Add funds via Paystack payment gateway</p>
              </div>
              <div className="mt-4 flex items-center text-sm font-medium text-blue-600">
                Deposit Now
                <ChevronRight className="ml-1 h-4 w-4" />
              </div>
            </div>
          </DialogTrigger>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-blue-100">
                <ArrowDownLeft className="h-6 w-6 text-blue-600" />
              </div>
              <DialogTitle className="text-center">Fund Wallet</DialogTitle>
              <DialogDescription className="text-center">
                Add funds to your cooperative wallet via Paystack
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 pt-4">
              {!paystackKey && (
                <Alert variant="destructive">
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription>
                    Paystack not configured. Go to Settings → Payment to set up Paystack.
                  </AlertDescription>
                </Alert>
              )}
              <div className="space-y-2">
                <Label className="text-sm font-medium">Amount (NGN)</Label>
                <Input
                  type="number"
                  placeholder="Enter amount (min ₦100)"
                  value={depositAmount}
                  onChange={(e) => setDepositAmount(e.target.value)}
                  min="100"
                  className="h-12 text-lg"
                />
                <p className="text-xs text-muted-foreground">Minimum deposit: ₦100</p>
              </div>
              {error && (
                <Alert variant="destructive">
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}
              {paystackKey && adminInfo && isValidDeposit ? (
                <PaystackButton
                  publicKey={paystackKey}
                  email={adminInfo.email}
                  amount={depositAmountValue}
                  reference={`COOP-${organizationId.slice(0, 8)}-${Date.now()}`}
                  metadata={{
                    custom_fields: [
                      { display_name: "Organization ID", variable_name: "organization_id", value: organizationId },
                      { display_name: "Deposit Type", variable_name: "deposit_type", value: "cooperative_wallet" },
                      { display_name: "Admin ID", variable_name: "admin_id", value: adminInfo.id },
                      { display_name: "Admin Name", variable_name: "admin_name", value: adminInfo.name },
                    ],
                    organization_id: organizationId,
                    deposit_type: "cooperative_wallet_funding",
                    admin_id: adminInfo.id,
                    admin_name: adminInfo.name,
                  }}
                  onSuccess={handlePaystackSuccess}
                  onClose={handlePaystackClose}
                  className="h-12 w-full bg-[#000080] text-base font-medium hover:bg-[#000060]"
                >
                  <Plus className="mr-2 h-5 w-5" />
                  Pay {formatCurrency(depositAmountValue)} with Paystack
                </PaystackButton>
              ) : (
                <Button disabled className="h-12 w-full bg-[#000080] text-base font-medium hover:bg-[#000060]">
                  <Plus className="mr-2 h-5 w-5" />
                  {!isValidDeposit ? "Enter amount (min ₦100)" : "Loading..."}
                </Button>
              )}
            </div>
          </DialogContent>
        </Dialog>

        {/* Withdraw Card */}
        <Dialog
          open={withdrawOpen}
          onOpenChange={(open) => {
            setWithdrawOpen(open)
            resetState()
          }}
        >
          <DialogTrigger asChild>
            <div className="group relative cursor-pointer overflow-hidden rounded-xl border border-red-200 bg-gradient-to-br from-red-50 to-orange-50 p-6 transition-all hover:shadow-lg hover:shadow-red-100">
              <div className="absolute right-4 top-4 rounded-full bg-red-100 p-3 transition-transform group-hover:scale-110">
                <ArrowUpRight className="h-6 w-6 text-red-600" />
              </div>
              <div className="space-y-2">
                <h3 className="text-lg font-semibold text-gray-900">Withdraw</h3>
                <p className="text-sm text-gray-600">Transfer funds to your bank account</p>
              </div>
              <div className="mt-4 flex items-center text-sm font-medium text-red-600">
                Withdraw Now
                <ChevronRight className="ml-1 h-4 w-4" />
              </div>
            </div>
          </DialogTrigger>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-red-100">
                <ArrowUpRight className="h-6 w-6 text-red-600" />
              </div>
              <DialogTitle className="text-center">Withdraw to Bank</DialogTitle>
              <DialogDescription className="text-center">
                Available Balance: {formatCurrency(walletBalance)}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 pt-4">
              <div className="space-y-2">
                <Label className="text-sm font-medium">Amount (NGN)</Label>
                <Input
                  type="number"
                  placeholder="Enter amount"
                  value={withdrawAmount}
                  onChange={(e) => setWithdrawAmount(e.target.value)}
                  min="0"
                  max={walletBalance}
                />
              </div>
              <div className="space-y-2">
                <Label className="text-sm font-medium">Bank</Label>
                <Select value={selectedBank} onValueChange={setSelectedBank}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select bank" />
                  </SelectTrigger>
                  <SelectContent className="max-h-60">
                    {banks.map((bank) => (
                      <SelectItem key={bank.code} value={bank.code}>
                        {bank.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="text-sm font-medium">Account Number</Label>
                <div className="flex gap-2">
                  <Input
                    placeholder="Enter account number"
                    value={accountNumber}
                    onChange={(e) => setAccountNumber(e.target.value)}
                    maxLength={10}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={verifyAccount}
                    disabled={isVerifyingAccount || !accountNumber || !selectedBank}
                  >
                    {isVerifyingAccount ? <Loader2 className="h-4 w-4 animate-spin" /> : "Verify"}
                  </Button>
                </div>
              </div>
              {accountName && (
                <Alert className="border-blue-200 bg-blue-50">
                  <CheckCircle className="h-4 w-4 text-blue-600" />
                  <AlertDescription className="text-blue-800">Account: {accountName}</AlertDescription>
                </Alert>
              )}
              <div className="space-y-2">
                <Label className="text-sm font-medium">Description (Optional)</Label>
                <Textarea
                  placeholder="Add a note..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={2}
                />
              </div>
              {error && (
                <Alert variant="destructive">
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}
              <Button
                onClick={handleWithdraw}
                disabled={isWithdrawing || !withdrawAmount || !accountName}
                className="h-12 w-full bg-red-600 text-base font-medium hover:bg-red-700"
              >
                {isWithdrawing ? (
                  <>
                    <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                    Processing...
                  </>
                ) : (
                  <>
                    <ArrowUpRight className="mr-2 h-5 w-5" />
                    Withdraw to Bank
                  </>
                )}
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        {/* Transfer Card */}
        <Dialog
          open={transferOpen}
          onOpenChange={(open) => {
            setTransferOpen(open)
            resetState()
          }}
        >
          <DialogTrigger asChild>
            <div className="group relative cursor-pointer overflow-hidden rounded-xl border border-purple-200 bg-gradient-to-br from-purple-50 to-indigo-50 p-6 transition-all hover:shadow-lg hover:shadow-purple-100">
              <div className="absolute right-4 top-4 rounded-full bg-purple-100 p-3 transition-transform group-hover:scale-110">
                <Send className="h-6 w-6 text-purple-600" />
              </div>
              <div className="space-y-2">
                <h3 className="text-lg font-semibold text-gray-900">Transfer</h3>
                <p className="text-sm text-gray-600">Send funds to member wallets</p>
              </div>
              <div className="mt-4 flex items-center text-sm font-medium text-purple-600">
                Transfer Now
                <ChevronRight className="ml-1 h-4 w-4" />
              </div>
            </div>
          </DialogTrigger>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-purple-100">
                <Send className="h-6 w-6 text-purple-600" />
              </div>
              <DialogTitle className="text-center">Transfer to Member</DialogTitle>
              <DialogDescription className="text-center">
                Available Balance: {formatCurrency(walletBalance)}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 pt-4">
              <div className="space-y-2">
                <Label className="text-sm font-medium">Select Member</Label>
                <Select value={selectedMember} onValueChange={setSelectedMember}>
                  <SelectTrigger>
                    <SelectValue placeholder="Choose a member" />
                  </SelectTrigger>
                  <SelectContent className="max-h-60">
                    {members.map((member) => (
                      <SelectItem key={member.id} value={member.id}>
                        {member.full_name} ({member.member_id})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="text-sm font-medium">Amount (NGN)</Label>
                <Input
                  type="number"
                  placeholder="Enter amount"
                  value={transferAmount}
                  onChange={(e) => setTransferAmount(e.target.value)}
                  min="0"
                  max={walletBalance}
                />
              </div>
              <div className="space-y-2">
                <Label className="text-sm font-medium">Description (Optional)</Label>
                <Textarea
                  placeholder="Add a note..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={2}
                />
              </div>
              {error && (
                <Alert variant="destructive">
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}
              <Button
                onClick={handleTransfer}
                disabled={isTransferring || !transferAmount || !selectedMember}
                className="h-12 w-full bg-purple-600 text-base font-medium hover:bg-purple-700"
              >
                {isTransferring ? (
                  <>
                    <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                    Processing...
                  </>
                ) : (
                  <>
                    <Send className="mr-2 h-5 w-5" />
                    Transfer Funds
                  </>
                )}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  )
}

export function CooperativeWalletActions(props: WalletActionsProps) {
  return <WalletActions {...props} />
}
