"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Loader2, Wallet, CheckCircle, AlertCircle } from "lucide-react"
import { toast } from "sonner"

interface GenerateAccountSectionProps {
  onAccountGenerated: () => void
}

export function GenerateAccountSection({ onAccountGenerated }: GenerateAccountSectionProps) {
  const [generating, setGenerating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)

  const handleGenerateAccount = async () => {
    setGenerating(true)
    setError(null)

    try {
      const res = await fetch("/api/member/wallet/generate-account", {
        method: "POST",
        credentials: "include",
      })

      const data = await res.json()

      if (!res.ok) {
        setError(data.error || "Failed to generate account number")
        toast.error(data.error || "Failed to generate account number")
        return
      }

      setSuccess(true)
      toast.success("Account number generated successfully!")
      
      // Refresh data after a short delay
      setTimeout(() => {
        onAccountGenerated()
      }, 1500)
    } catch (err) {
      setError("An error occurred. Please try again.")
      toast.error("An error occurred")
    } finally {
      setGenerating(false)
    }
  }

  if (success) {
    return (
      <div className="text-center py-6">
        <div className="inline-flex items-center justify-center w-16 h-16 bg-green-100 rounded-full mb-4">
          <CheckCircle className="h-8 w-8 text-green-600" />
        </div>
        <h3 className="text-lg font-semibold text-green-700 mb-2">Account Generated!</h3>
        <p className="text-sm text-muted-foreground">Your 10-digit account number has been created.</p>
        <div className="flex items-center justify-center gap-2 mt-3">
          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
          <span className="text-sm text-muted-foreground">Loading account details...</span>
        </div>
      </div>
    )
  }

  return (
    <div className="text-center py-6">
      <div className="inline-flex items-center justify-center w-16 h-16 bg-blue-100 rounded-full mb-4">
        <Wallet className="h-8 w-8 text-[#000080]" />
      </div>
      <h3 className="text-lg font-semibold mb-2">Generate Your Account Number</h3>
      <p className="text-sm text-muted-foreground mb-4 max-w-md mx-auto">
        Click the button below to generate your unique 10-digit account number. 
        This will enable you to receive funds, make deposits, and manage your wallet.
      </p>

      {error && (
        <Alert variant="destructive" className="mb-4 max-w-md mx-auto">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <Button
        onClick={handleGenerateAccount}
        disabled={generating}
        className="bg-[#000080] hover:bg-[#000060]"
        size="lg"
      >
        {generating ? (
          <>
            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            Generating Account...
          </>
        ) : (
          <>
            <Wallet className="h-4 w-4 mr-2" />
            Generate 10-Digit Account Number
          </>
        )}
      </Button>

      <p className="text-xs text-muted-foreground mt-4">
        Your account will be linked to Paystack for seamless transactions
      </p>
    </div>
  )
}
