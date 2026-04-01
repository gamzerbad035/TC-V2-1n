"use client"

import { useEffect, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Loader2, CheckCircle2, XCircle, AlertCircle } from "lucide-react"

export default function DepositVerifyPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [status, setStatus] = useState<"loading" | "success" | "error">("loading")
  const [message, setMessage] = useState("")
  const [amount, setAmount] = useState<number | null>(null)

  useEffect(() => {
    const reference = searchParams.get("reference") || searchParams.get("trxref")
    
    if (!reference) {
      setStatus("error")
      setMessage("No payment reference found")
      return
    }

    verifyPayment(reference)
  }, [searchParams])

  const verifyPayment = async (reference: string) => {
    try {
      const res = await fetch("/api/member/deposit/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ reference }),
      })

      const data = await res.json()

      if (res.ok && data.success) {
        setStatus("success")
        setAmount(data.amount)
        setMessage(data.message || "Your deposit was successful!")
      } else {
        setStatus("error")
        setMessage(data.error || "Payment verification failed")
      }
    } catch (error) {
      setStatus("error")
      setMessage("An error occurred while verifying your payment")
    }
  }

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency: "NGN",
    }).format(value)
  }

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <Card className="max-w-md w-full">
        <CardHeader className="text-center">
          {status === "loading" && (
            <>
              <div className="flex justify-center mb-4">
                <Loader2 className="h-12 w-12 animate-spin text-primary" />
              </div>
              <CardTitle>Verifying Payment</CardTitle>
              <CardDescription>Please wait while we confirm your deposit...</CardDescription>
            </>
          )}
          
          {status === "success" && (
            <>
              <div className="flex justify-center mb-4">
                <CheckCircle2 className="h-12 w-12 text-green-600" />
              </div>
              <CardTitle className="text-green-600">Payment Successful!</CardTitle>
              <CardDescription>{message}</CardDescription>
            </>
          )}
          
          {status === "error" && (
            <>
              <div className="flex justify-center mb-4">
                <XCircle className="h-12 w-12 text-red-600" />
              </div>
              <CardTitle className="text-red-600">Payment Failed</CardTitle>
              <CardDescription>{message}</CardDescription>
            </>
          )}
        </CardHeader>
        
        <CardContent className="space-y-4">
          {status === "success" && amount !== null && (
            <div className="text-center p-4 bg-green-50 rounded-lg border border-green-200">
              <p className="text-sm text-muted-foreground">Amount deposited</p>
              <p className="text-2xl font-bold text-green-600">{formatCurrency(amount)}</p>
            </div>
          )}

          {status !== "loading" && (
            <div className="flex flex-col gap-2">
              <Button onClick={() => router.push("/member/wallet")} className="w-full">
                Go to Wallet
              </Button>
              <Button 
                variant="outline" 
                onClick={() => router.push("/member/dashboard")}
                className="w-full"
              >
                Go to Dashboard
              </Button>
            </div>
          )}

          {status === "error" && (
            <div className="flex items-start gap-2 p-3 bg-yellow-50 rounded-lg border border-yellow-200">
              <AlertCircle className="h-5 w-5 text-yellow-600 flex-shrink-0 mt-0.5" />
              <p className="text-sm text-yellow-800">
                If you believe this is an error and your payment was successful, 
                please contact your cooperative admin with your payment reference.
              </p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
