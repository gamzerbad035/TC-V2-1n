"use client"

import { useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { CreditCard, Loader2, AlertCircle, CheckCircle } from "lucide-react"

interface LoanRepaymentDialogProps {
  loan: {
    id: string
    purpose?: string
    loan_amount: number
    monthly_payment?: number
  }
  walletBalance: number
  remainingBalance: number
}

export function LoanRepaymentDialog({ loan, walletBalance, remainingBalance }: LoanRepaymentDialogProps) {
  const router = useRouter()
  const repaymentRequest = useRef<string | null>(null)
  const [open, setOpen] = useState(false)
  const [amount, setAmount] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)

  const handleRepay = async () => {
    const repayAmount = Number(amount)

    if (!repayAmount || repayAmount <= 0) {
      setError("Please enter a valid amount")
      return
    }

    if (repayAmount > walletBalance) {
      setError(`Insufficient wallet balance. You have ₦${Number(walletBalance).toLocaleString()}`)
      return
    }

    if (repayAmount > remainingBalance) {
      setError(`Amount exceeds remaining balance of ₦${remainingBalance.toLocaleString()}`)
      return
    }

    setIsLoading(true)
    setError(null)

    try {
      const res = await fetch("/api/member/loan/repay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requestId: repaymentRequest.current ||= crypto.randomUUID(),
          loanId: loan.id,
          amount: repayAmount,
        }),
      })

      const data = await res.json()

      if (!res.ok) {
        throw new Error(data.error || "Failed to process repayment")
      }

      setSuccess(true)
      setTimeout(() => {
        setOpen(false)
        setSuccess(false)
        setAmount("")
        router.refresh()
      }, 2000)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to process repayment")
    } finally {
      setIsLoading(false)
    }
  }

  const setQuickAmount = (value: number) => {
    setAmount(Math.min(value, remainingBalance, walletBalance).toString())
    setError(null)
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline" className="gap-2 bg-transparent">
          <CreditCard className="h-4 w-4" />
          <span className="hidden md:inline">Repay</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Repay Loan</DialogTitle>
          <DialogDescription>Pay towards your {loan.purpose || "loan"} from your wallet balance</DialogDescription>
        </DialogHeader>

        {success ? (
          <div className="py-6 text-center">
            <CheckCircle className="mx-auto h-12 w-12 text-green-500" />
            <p className="mt-4 text-lg font-medium">Repayment Successful!</p>
            <p className="text-sm text-muted-foreground">Your payment has been processed</p>
          </div>
        ) : (
          <>
            <div className="space-y-4 py-4">
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div className="p-3 bg-muted rounded-lg">
                  <p className="text-muted-foreground">Wallet Balance</p>
                  <p className="font-bold text-lg">₦{Number(walletBalance).toLocaleString()}</p>
                </div>
                <div className="p-3 bg-muted rounded-lg">
                  <p className="text-muted-foreground">Remaining Loan</p>
                  <p className="font-bold text-lg text-orange-600">₦{remainingBalance.toLocaleString()}</p>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="amount">Repayment Amount (₦)</Label>
                <Input
                  id="amount"
                  type="number"
                  placeholder="Enter amount"
                  value={amount}
                  onChange={(e) => {
                    setAmount(e.target.value)
                    setError(null)
                  }}
                  min="0"
                  max={Math.min(remainingBalance, walletBalance)}
                />
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setQuickAmount(Number(loan.monthly_payment || remainingBalance / 6))}
                >
                  Monthly (₦{Number(loan.monthly_payment || remainingBalance / 6).toLocaleString()})
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={() => setQuickAmount(remainingBalance)}>
                  Full (₦{remainingBalance.toLocaleString()})
                </Button>
              </div>

              {error && (
                <Alert variant="destructive">
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}
            </div>

            <DialogFooter className="flex-col sm:flex-row gap-2">
              <Button variant="outline" onClick={() => setOpen(false)} disabled={isLoading}>
                Cancel
              </Button>
              <Button onClick={handleRepay} disabled={isLoading || !amount}>
                {isLoading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Processing...
                  </>
                ) : (
                  `Pay ₦${Number(amount || 0).toLocaleString()}`
                )}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

