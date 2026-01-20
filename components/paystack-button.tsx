"use client"

import type React from "react"

import { useState, useEffect, useRef } from "react"
import { Button } from "@/components/ui/button"
import { Loader2 } from "lucide-react"

interface PaystackButtonProps {
  publicKey: string
  email: string
  amount: number // in Naira
  reference?: string
  metadata?: Record<string, unknown>
  onSuccess: (reference: string) => void
  onClose: () => void
  disabled?: boolean
  className?: string
  children?: React.ReactNode
}

export function PaystackButton({
  publicKey,
  email,
  amount,
  reference,
  metadata,
  onSuccess,
  onClose,
  disabled = false,
  className = "",
  children,
}: PaystackButtonProps) {
  const [loading, setLoading] = useState(false)
  const [scriptLoaded, setScriptLoaded] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Store callbacks in refs to ensure they're always current
  const onSuccessRef = useRef(onSuccess)
  const onCloseRef = useRef(onClose)

  // Update refs when callbacks change
  useEffect(() => {
    onSuccessRef.current = onSuccess
    onCloseRef.current = onClose
  }, [onSuccess, onClose])

  useEffect(() => {
    // Check if script already exists
    const existingScript = document.querySelector('script[src="https://js.paystack.co/v1/inline.js"]')

    if (existingScript) {
      setScriptLoaded(true)
      return
    }

    // Load Paystack script
    const script = document.createElement("script")
    script.src = "https://js.paystack.co/v1/inline.js"
    script.async = true

    script.onload = () => {
      console.log("[v0] Paystack script loaded successfully")
      setScriptLoaded(true)
    }

    script.onerror = () => {
      console.error("[v0] Failed to load Paystack script")
      setError("Failed to load payment system")
    }

    document.body.appendChild(script)

    return () => {
      // Don't remove script as other components might need it
    }
  }, [])

  const handlePayment = () => {
    setLoading(true)
    setError(null)

    try {
      // Validate inputs
      if (!publicKey) {
        throw new Error("Paystack public key is required")
      }
      if (!email) {
        throw new Error("Email is required")
      }
      if (!amount || amount < 100) {
        throw new Error("Amount must be at least ₦100")
      }

      // Check if PaystackPop is available
      if (typeof window === "undefined") {
        throw new Error("Window not available")
      }

      const PaystackPop = (window as any).PaystackPop

      if (!PaystackPop) {
        throw new Error("Payment system not loaded. Please refresh the page.")
      }

      const ref = reference || `TXN-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
      const amountInKobo = Math.round(amount * 100)

      console.log("[v0] Initializing Paystack payment:", {
        email,
        amount: amountInKobo,
        reference: ref,
      })

      // Create the handler with properly bound callbacks
      const handler = PaystackPop.setup({
        key: publicKey,
        email: email,
        amount: amountInKobo,
        currency: "NGN",
        ref: ref,
        metadata: metadata || {},
        callback: (response: { reference: string }) => {
          console.log("[v0] Paystack callback triggered:", response.reference)
          setLoading(false)
          onSuccessRef.current(response.reference)
        },
        onClose: () => {
          console.log("[v0] Paystack popup closed")
          setLoading(false)
          onCloseRef.current()
        },
      })

      // Open the payment popup
      handler.openIframe()
    } catch (err) {
      console.error("[v0] Paystack initialization error:", err)
      setError(err instanceof Error ? err.message : "Payment initialization failed")
      setLoading(false)
    }
  }

  if (error) {
    return (
      <div className="text-sm text-red-600">
        {error}
        <Button
          variant="link"
          size="sm"
          onClick={() => {
            setError(null)
            window.location.reload()
          }}
          className="ml-2"
        >
          Retry
        </Button>
      </div>
    )
  }

  return (
    <Button onClick={handlePayment} disabled={disabled || loading || !scriptLoaded} className={className}>
      {loading ? (
        <>
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Processing...
        </>
      ) : !scriptLoaded ? (
        <>
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Loading...
        </>
      ) : (
        children || "Pay with Paystack"
      )}
    </Button>
  )
}
