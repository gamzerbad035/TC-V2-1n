"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Loader2, Wallet, CheckCircle, AlertCircle, Info } from "lucide-react"
import { toast } from "sonner"

interface GenerateAccountSectionProps {
  onAccountGenerated: () => void
}

export function GenerateAccountSection({ onAccountGenerated }: GenerateAccountSectionProps) {
  const [generating, setGenerating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [requiresSetup, setRequiresSetup] = useState(false)
  const [success, setSuccess] = useState(false)
  const [accountDetails, setAccountDetails] = useState<{
    accountNumber: string
    bankName: string
    accountName: string
    isPaystackAccount: boolean
  } | null>(null)

  const handleGenerateAccount = async () => {
    setGenerating(true)
    setError(null)
    setErrorMessage(null)
    setRequiresSetup(false)

    try {
      const res = await fetch("/api/member/wallet/generate-account", {
        method: "POST",
        credentials: "include",
      })

      const data = await res.json()

      if (!res.ok) {
        setError(data.error || "Failed to generate account number")
        setErrorMessage(data.message || data.error)
        setRequiresSetup(data.requiresSetup || false)
        
        toast.error(data.error || "Failed to generate account number")
        return
      }

      setSuccess(true)
      setAccountDetails({
        accountNumber: data.accountNumber,
        bankName: data.bankName,
        accountName: data.accountName,
        isPaystackAccount: data.isPaystackAccount || false,
      })
      
      toast.success(data.message || "Virtual account created successfully!")
      
      // Refresh data after a short delay
      setTimeout(() => {
        onAccountGenerated()
      }, 1500)
    } catch (err: any) {
      setError("An error occurred. Please try again.")
      setErrorMessage(err.message || "An unexpected error occurred")
      toast.error("An error occurred")
    } finally {
      setGenerating(false)
    }
  }

  if (success && accountDetails) {
    return (
      <div className="text-center py-6">
        <div className="inline-flex items-center justify-center w-16 h-16 bg-green-100 rounded-full mb-4">
          <CheckCircle className="h-8 w-8 text-green-600" />
        </div>
        <h3 className="text-lg font-semibold text-green-700 mb-2">
          {accountDetails.isPaystackAccount ? "Real Virtual Account Created!" : "Account Generated!"}
        </h3>
        <p className="text-sm text-muted-foreground mb-4">
          {accountDetails.isPaystackAccount 
            ? "Your Paystack virtual account is ready to receive deposits" 
            : "Your account number has been created"}
        </p>
        
        {accountDetails.isPaystackAccount && (
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-4 max-w-md mx-auto">
            <div className="text-sm space-y-1">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Bank:</span>
                <span className="font-medium">{accountDetails.bankName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Account Number:</span>
                <span className="font-medium">{accountDetails.accountNumber}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Account Name:</span>
                <span className="font-medium text-xs">{accountDetails.accountName}</span>
              </div>
            </div>
          </div>
        )}
        
        <div className="flex items-center justify-center gap-2 mt-3">
          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
          <span className="text-sm text-muted-foreground">Updating wallet details...</span>
        </div>
      </div>
    )
  }

  return (
    <div className="text-center py-6 px-4">
      <div className="inline-flex items-center justify-center w-16 h-16 bg-blue-100 rounded-full mb-4">
        <Wallet className="h-8 w-8 text-[#0055E7]" />
      </div>
      <h3 className="text-lg font-semibold mb-2">Generate Your Virtual Account</h3>
      <p className="text-sm text-muted-foreground mb-4 max-w-md mx-auto">
        Generate a real Paystack virtual account number to receive deposits instantly. 
        Transfer funds to this account and your wallet will be credited automatically.
      </p>

      {requiresSetup && (
        <Alert className="mb-4 max-w-md mx-auto border-yellow-500 bg-yellow-50">
          <Info className="h-4 w-4 text-yellow-600" />
          <AlertTitle className="text-yellow-800">Setup Required</AlertTitle>
          <AlertDescription className="text-yellow-700">
            {errorMessage || "Your cooperative needs to configure Paystack API credentials. Please contact your administrator."}
          </AlertDescription>
        </Alert>
      )}

      {error && !requiresSetup && (
        <Alert variant="destructive" className="mb-4 max-w-md mx-auto">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Failed to Generate Account</AlertTitle>
          <AlertDescription className="text-left">
            {errorMessage || error}
          </AlertDescription>
        </Alert>
      )}

      <Button
        onClick={handleGenerateAccount}
        disabled={generating || requiresSetup}
        className="bg-[#0055E7] hover:bg-[#0044B8]"
        size="lg"
      >
        {generating ? (
          <>
            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            Creating Virtual Account...
          </>
        ) : (
          <>
            <Wallet className="h-4 w-4 mr-2" />
            Generate Virtual Account Number
          </>
        )}
      </Button>

      {!requiresSetup && (
        <Alert className="mt-4 max-w-md mx-auto bg-blue-50 border-blue-200">
          <Info className="h-4 w-4 text-blue-600" />
          <AlertDescription className="text-sm text-blue-800">
            <strong>How it works:</strong> You'll receive a real bank account number powered by Paystack. 
            Any transfer to this account will instantly credit your wallet.
          </AlertDescription>
        </Alert>
      )}
    </div>
  )
}
