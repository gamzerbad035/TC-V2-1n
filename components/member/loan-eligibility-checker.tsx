"use client"

import { useState } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Loader2,
  Calculator,
  TrendingUp,
  Shield,
  Clock,
  DollarSign,
  Users,
  BadgeCheck,
} from "lucide-react"
import { Progress } from "@/components/ui/progress"

interface LoanType {
  id: string
  name: string
  code: string
  min_amount: number
  max_amount: number
  interest_rate: number
  min_duration_months: number
  max_duration_months: number
  description: string
}

interface EligibilityResult {
  isEligible: boolean
  eligibilityScore: number
  maxEligibleAmount: number
  recommendedAmount: number
  checks: {
    membershipDuration: { passed: boolean; reason?: string; value?: number; required?: number }
    savingsBalance: { passed: boolean; reason?: string; value?: number; required?: number }
    contributionsUpToDate: { passed: boolean; reason?: string }
    activeLoans: { passed: boolean; reason?: string; value?: number; required?: number }
    creditHistory: { passed: boolean; reason?: string; value?: number; required?: number }
    age: { passed: boolean; reason?: string; value?: number; required?: number }
  }
  failedChecks: string[]
  warnings: string[]
  memberName: string
  loanTypeName: string
}

interface LoanEligibilityCheckerProps {
  loanTypes: LoanType[]
  onEligible?: (loanTypeId: string, amount: number) => void
}

export function LoanEligibilityChecker({ loanTypes, onEligible }: LoanEligibilityCheckerProps) {
  const [selectedLoanType, setSelectedLoanType] = useState<string>("")
  const [requestedAmount, setRequestedAmount] = useState<string>("")
  const [requestedDuration, setRequestedDuration] = useState<string>("")
  const [checking, setChecking] = useState(false)
  const [result, setResult] = useState<EligibilityResult | null>(null)

  const selectedType = loanTypes.find((lt) => lt.id === selectedLoanType)

  const handleCheckEligibility = async () => {
    if (!selectedLoanType) {
      return
    }

    setChecking(true)
    setResult(null)

    try {
      const res = await fetch("/api/member/loans/eligibility", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          loanTypeId: selectedLoanType,
          requestedAmount: requestedAmount ? Number(requestedAmount) : null,
          requestedDuration: requestedDuration ? Number(requestedDuration) : null,
        }),
      })

      if (!res.ok) {
        const error = await res.json()
        throw new Error(error.error || "Failed to check eligibility")
      }

      const data = await res.json()
      setResult(data)
    } catch (error) {
      console.error("Eligibility check error:", error)
      alert(error instanceof Error ? error.message : "Failed to check eligibility")
    } finally {
      setChecking(false)
    }
  }

  const CheckItem = ({
    icon: Icon,
    label,
    check,
  }: {
    icon: any
    label: string
    check: { passed: boolean; reason?: string; value?: any; required?: any }
  }) => (
    <div className="flex items-start gap-3 p-3 rounded-lg border bg-card">
      <div className={`mt-0.5 ${check.passed ? "text-green-600" : "text-red-600"}`}>
        {check.passed ? <CheckCircle2 className="h-5 w-5" /> : <XCircle className="h-5 w-5" />}
      </div>
      <div className="flex-1">
        <div className="flex items-center gap-2">
          <Icon className="h-4 w-4 text-muted-foreground" />
          <p className="font-medium text-sm">{label}</p>
        </div>
        {check.reason && <p className="text-xs text-muted-foreground mt-1">{check.reason}</p>}
        {check.value !== undefined && check.required !== undefined && (
          <p className="text-xs text-muted-foreground mt-1">
            Current: {typeof check.value === "number" && label.includes("₦") 
              ? `₦${check.value.toLocaleString()}` 
              : check.value} / Required: {typeof check.required === "number" && label.includes("₦")
              ? `₦${check.required.toLocaleString()}`
              : check.required}
          </p>
        )}
      </div>
    </div>
  )

  return (
    <div className="space-y-6">
      {/* Eligibility Checker Form */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Shield className="h-5 w-5 text-primary" />
            <CardTitle>Check Loan Eligibility</CardTitle>
          </div>
          <CardDescription>
            Find out if you're eligible for a loan and how much you can borrow
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Loan Type Selection */}
          <div className="space-y-2">
            <Label htmlFor="loanType">Select Loan Type *</Label>
            <Select value={selectedLoanType} onValueChange={setSelectedLoanType}>
              <SelectTrigger id="loanType">
                <SelectValue placeholder="Choose a loan type" />
              </SelectTrigger>
              <SelectContent>
                {loanTypes.map((type) => (
                  <SelectItem key={type.id} value={type.id}>
                    <div className="flex flex-col">
                      <span className="font-medium">{type.name}</span>
                      <span className="text-xs text-muted-foreground">
                        {type.interest_rate}% interest · ₦{type.min_amount.toLocaleString()} - ₦
                        {type.max_amount.toLocaleString()}
                      </span>
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {selectedType && (
              <p className="text-sm text-muted-foreground">{selectedType.description}</p>
            )}
          </div>

          {/* Optional: Requested Amount */}
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="amount">Desired Amount (Optional)</Label>
              <Input
                id="amount"
                type="number"
                placeholder="Enter amount"
                value={requestedAmount}
                onChange={(e) => setRequestedAmount(e.target.value)}
                min={selectedType?.min_amount}
                max={selectedType?.max_amount}
              />
              {selectedType && (
                <p className="text-xs text-muted-foreground">
                  Range: ₦{selectedType.min_amount.toLocaleString()} - ₦
                  {selectedType.max_amount.toLocaleString()}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="duration">Repayment Period (Optional)</Label>
              <Select value={requestedDuration} onValueChange={setRequestedDuration}>
                <SelectTrigger id="duration">
                  <SelectValue placeholder="Select duration" />
                </SelectTrigger>
                <SelectContent>
                  {selectedType &&
                    Array.from(
                      { length: selectedType.max_duration_months - selectedType.min_duration_months + 1 },
                      (_, i) => selectedType.min_duration_months + i
                    )
                      .filter((m) => m % 3 === 0 || m === selectedType.min_duration_months)
                      .map((months) => (
                        <SelectItem key={months} value={months.toString()}>
                          {months} months
                        </SelectItem>
                      ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <Button
            onClick={handleCheckEligibility}
            disabled={!selectedLoanType || checking}
            className="w-full"
            size="lg"
          >
            {checking ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Checking Eligibility...
              </>
            ) : (
              <>
                <Calculator className="mr-2 h-4 w-4" />
                Check My Eligibility
              </>
            )}
          </Button>
        </CardContent>
      </Card>

      {/* Eligibility Results */}
      {result && (
        <div className="space-y-4">
          {/* Overall Status */}
          <Card className={result.isEligible ? "border-green-500" : "border-red-500"}>
            <CardContent className="pt-6">
              <div className="flex items-start gap-4">
                <div
                  className={`p-3 rounded-full ${
                    result.isEligible ? "bg-green-100 text-green-600" : "bg-red-100 text-red-600"
                  }`}
                >
                  {result.isEligible ? (
                    <BadgeCheck className="h-8 w-8" />
                  ) : (
                    <XCircle className="h-8 w-8" />
                  )}
                </div>
                <div className="flex-1">
                  <h3 className="text-2xl font-bold">
                    {result.isEligible ? "You're Eligible!" : "Not Eligible Yet"}
                  </h3>
                  <p className="text-muted-foreground mt-1">
                    {result.isEligible
                      ? `You can apply for a ${result.loanTypeName} loan`
                      : "Please review the requirements below"}
                  </p>

                  {/* Eligibility Score */}
                  <div className="mt-4 space-y-2">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-medium">Eligibility Score</span>
                      <span className="font-bold">{result.eligibilityScore}%</span>
                    </div>
                    <Progress value={result.eligibilityScore} className="h-2" />
                  </div>

                  {/* Max Eligible Amount */}
                  {result.isEligible && (
                    <div className="grid gap-4 md:grid-cols-2 mt-6">
                      <div className="p-4 rounded-lg bg-primary/5 border">
                        <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
                          <TrendingUp className="h-4 w-4" />
                          <span>Maximum You Can Borrow</span>
                        </div>
                        <p className="text-2xl font-bold text-primary">
                          ₦{result.maxEligibleAmount.toLocaleString()}
                        </p>
                      </div>
                      <div className="p-4 rounded-lg bg-green-50 border border-green-200">
                        <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
                          <DollarSign className="h-4 w-4" />
                          <span>Recommended Amount</span>
                        </div>
                        <p className="text-2xl font-bold text-green-600">
                          ₦{result.recommendedAmount.toLocaleString()}
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Call to Action */}
                  {result.isEligible && onEligible && (
                    <Button
                      onClick={() => onEligible(selectedLoanType, result.recommendedAmount)}
                      className="w-full mt-6"
                      size="lg"
                    >
                      Apply for Loan Now
                    </Button>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Warnings */}
          {result.warnings.length > 0 && (
            <Alert>
              <AlertTriangle className="h-4 w-4" />
              <AlertTitle>Important Notes</AlertTitle>
              <AlertDescription>
                <ul className="list-disc list-inside space-y-1 mt-2">
                  {result.warnings.map((warning, idx) => (
                    <li key={idx} className="text-sm">
                      {warning}
                    </li>
                  ))}
                </ul>
              </AlertDescription>
            </Alert>
          )}

          {/* Detailed Checks */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Eligibility Requirements</CardTitle>
              <CardDescription>Detailed breakdown of all eligibility checks</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <CheckItem
                icon={Clock}
                label="Membership Duration"
                check={result.checks.membershipDuration}
              />
              <CheckItem
                icon={DollarSign}
                label="Savings Balance (₦)"
                check={result.checks.savingsBalance}
              />
              <CheckItem icon={TrendingUp} label="Contributions" check={result.checks.contributionsUpToDate} />
              <CheckItem icon={Users} label="Active Loans" check={result.checks.activeLoans} />
              <CheckItem icon={Shield} label="Credit History" check={result.checks.creditHistory} />
              <CheckItem icon={BadgeCheck} label="Age Requirement" check={result.checks.age} />
            </CardContent>
          </Card>

          {/* Failed Checks Summary */}
          {!result.isEligible && result.failedChecks.length > 0 && (
            <Card className="border-red-200 bg-red-50">
              <CardHeader>
                <CardTitle className="text-red-600 flex items-center gap-2">
                  <XCircle className="h-5 w-5" />
                  Requirements Not Met
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="space-y-2">
                  {result.failedChecks.map((check, idx) => (
                    <li key={idx} className="flex items-start gap-2 text-sm">
                      <XCircle className="h-4 w-4 text-red-600 mt-0.5 flex-shrink-0" />
                      <span>{check}</span>
                    </li>
                  ))}
                </ul>
                <div className="mt-4 p-3 bg-white rounded border">
                  <p className="text-sm font-medium">What you can do:</p>
                  <ul className="text-sm text-muted-foreground mt-2 space-y-1 list-disc list-inside">
                    <li>Continue making regular contributions</li>
                    <li>Increase your savings balance</li>
                    <li>Wait for your membership duration requirement</li>
                    <li>Contact your cooperative administrator for assistance</li>
                  </ul>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </div>
  )
}
