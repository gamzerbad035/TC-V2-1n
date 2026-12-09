"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Loader2, AlertCircle, CheckCircle2 } from "lucide-react"
import { toast } from "sonner"

interface SavingsProgramEnrollmentFormProps {
  program: {
    id: string
    name: string
    minimum_contribution: number
    target_amount: number
  }
  onClose: () => void
  onSuccess: () => void
}

export function SavingsProgramEnrollmentForm({ program, onClose, onSuccess }: SavingsProgramEnrollmentFormProps) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [frequency, setFrequency] = useState("monthly")
  const [contributionAmount, setContributionAmount] = useState("")
  const [customDates, setCustomDates] = useState("")

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError("")

    if (!contributionAmount) {
      setError("Please enter a contribution amount")
      return
    }

    const amount = Number(contributionAmount)
    if (amount <= 0) {
      setError("Contribution amount must be greater than 0")
      return
    }

    if (program.minimum_contribution && amount < program.minimum_contribution) {
      setError(`Minimum contribution is ₦${program.minimum_contribution.toLocaleString()}`)
      return
    }

    if (frequency === "custom" && !customDates) {
      setError("Please enter custom contribution dates")
      return
    }

    if (frequency === "custom") {
      const dates = customDates.split(",").map((d) => parseInt(d.trim()))
      if (dates.some((d) => isNaN(d) || d < 1 || d > 31)) {
        setError("Please enter valid day numbers (1-31) separated by commas")
        return
      }
    }

    setLoading(true)

    try {
      const res = await fetch("/api/member/savings-programs", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          programId: program.id,
          contributionAmount: amount,
          contributionFrequency: frequency,
          customDates: frequency === "custom" ? JSON.stringify(customDates.split(",").map((d) => parseInt(d.trim()))) : null,
        }),
      })

      const data = await res.json()

      if (!res.ok) {
        setError(data.error || "Failed to enroll in program")
        return
      }

      toast.success(data.message || "Enrolled successfully!")
      onSuccess()
      onClose()
    } catch (err) {
      console.error("Error enrolling:", err)
      setError("An error occurred. Please try again.")
    } finally {
      setLoading(false)
    }
  }

  return (
    <DialogContent className="max-w-md">
      <DialogHeader>
        <DialogTitle>Enroll in {program.name}</DialogTitle>
        <DialogDescription>Set up your contribution plan for this savings program</DialogDescription>
      </DialogHeader>

      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Program Info */}
        <Card className="bg-blue-50 border-blue-200">
          <CardContent className="pt-4">
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-gray-600">Target Amount:</span>
                <span className="font-semibold">₦{program.target_amount.toLocaleString()}</span>
              </div>
              {program.minimum_contribution > 0 && (
                <div className="flex justify-between">
                  <span className="text-gray-600">Minimum Contribution:</span>
                  <span className="font-semibold">₦{program.minimum_contribution.toLocaleString()}</span>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Contribution Amount */}
        <div className="space-y-2">
          <Label htmlFor="amount">Contribution Amount (₦) *</Label>
          <Input
            id="amount"
            type="number"
            placeholder={program.minimum_contribution ? `Min: ${program.minimum_contribution}` : "5000"}
            value={contributionAmount}
            onChange={(e) => setContributionAmount(e.target.value)}
            min={program.minimum_contribution || 0}
            step="100"
            required
          />
          <p className="text-xs text-gray-500">Enter the amount you want to contribute</p>
        </div>

        {/* Frequency */}
        <div className="space-y-2">
          <Label htmlFor="frequency">Contribution Frequency *</Label>
          <Select value={frequency} onValueChange={setFrequency}>
            <SelectTrigger id="frequency">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="weekly">Weekly</SelectItem>
              <SelectItem value="biweekly">Bi-weekly (Every 2 weeks)</SelectItem>
              <SelectItem value="monthly">Monthly</SelectItem>
              <SelectItem value="quarterly">Quarterly (Every 3 months)</SelectItem>
              <SelectItem value="annually">Annually (Every year)</SelectItem>
              <SelectItem value="custom">Custom Dates</SelectItem>
            </SelectContent>
          </Select>
          <p className="text-xs text-gray-500">How often should contributions be made?</p>
        </div>

        {/* Custom Dates */}
        {frequency === "custom" && (
          <div className="space-y-2 p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
            <Label htmlFor="custom-dates">Contribution Days of Month *</Label>
            <Input
              id="custom-dates"
              placeholder="1,15"
              value={customDates}
              onChange={(e) => setCustomDates(e.target.value)}
              required={frequency === "custom"}
            />
            <p className="text-xs text-gray-500">
              Enter the days of each month when you&apos;d like to contribute (e.g., &quot;1,15&quot; for 1st and 15th)
            </p>
          </div>
        )}

        {/* Error Alert */}
        {error && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {/* Buttons */}
        <div className="flex gap-2 pt-4">
          <Button type="button" variant="outline" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button type="submit" disabled={loading} className="flex-1 bg-[#0055E7] hover:bg-[#0044B8]">
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Enrolling...
              </>
            ) : (
              <>
                <CheckCircle2 className="h-4 w-4 mr-2" />
                Confirm Enrollment
              </>
            )}
          </Button>
        </div>
      </form>
    </DialogContent>
  )
}
