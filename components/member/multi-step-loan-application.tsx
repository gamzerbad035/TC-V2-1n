"use client";
import { Identity } from "@/components/loans/identity";
import { LoanQuotePreview } from "@/components/shared/loan-quote-preview";
import { productQuote } from "@/lib/loan-quote";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Checkbox } from "@/components/ui/checkbox";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle,
  FileText,
  Users,
  Briefcase,
  CreditCard,
  Loader2,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";

interface LoanType {
  id: string;
  name: string;
  requires_guarantor?: boolean;
  num_guarantors_required?: number;
  interest_rate: number;
  interest_type?: string;
  processing_fee_percent?: number;
  requires_collateral?: boolean;
  description?: string | null;
  min_savings_percent?: number;
  membership_months?: number;
  savings_floor?: number;
  savings_multiple?: number;
  open_limit?: number;
  guarantee_limit?: number;
  grace_days?: number;
  min_amount: number;
  max_amount: number;
  min_duration_months: number;
  max_duration_months: number;
}

interface FormData {
  // Step 1: Loan Details
  loanTypeId: string;
  amount: string;
  duration: string;
  purpose: string;

  // Step 2: Personal Details
  applicantAddress: string;
  employmentStatus: string;
  employerName: string;
  employerAddress: string;
  monthlyIncome: string;

  // Step 3: Guarantor 1
  guarantorName: string;
  guarantorPhone: string;
  guarantorEmail: string;
  guarantorAddress: string;
  guarantorRelationship: string;
  guarantorOccupation: string;

  // Step 4: Guarantor 2 (Optional)
  guarantor2Name: string;
  guarantor2Phone: string;
  guarantor2Email: string;
  guarantor2Address: string;
  guarantor2Relationship: string;
  guarantor2Occupation: string;

  guarantorNumber: string;
  guarantor2Number: string;
  additionalNotes: string;
  acceptTerms: boolean;
}

interface MultiStepLoanApplicationProps {
  loanTypes: LoanType[];
  memberName: string;
  initialLoanTypeId?: string;
  onSuccess?: () => void;
}

export function MultiStepLoanApplication({
  loanTypes,
  memberName,
  initialLoanTypeId = "",
  onSuccess,
}: MultiStepLoanApplicationProps) {
  const router = useRouter();
  const [eligibleLimit, setEligibleLimit] = useState<number | null>(null);
  const [identityReady, setIdentityReady] = useState(false);
  const [currentStep, setCurrentStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);

  const [formData, setFormData] = useState<FormData>({
    loanTypeId: loanTypes.some((type) => type.id === initialLoanTypeId)
      ? initialLoanTypeId
      : loanTypes.length === 1
        ? loanTypes[0].id
        : "",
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
    guarantor2Name: "",
    guarantor2Phone: "",
    guarantor2Email: "",
    guarantor2Address: "",
    guarantor2Relationship: "",
    guarantor2Occupation: "",
    guarantorNumber: "",
    guarantor2Number: "",
    additionalNotes: "",
    acceptTerms: false,
  });

  const selectedType = loanTypes.find((lt) => lt.id === formData.loanTypeId);

  const requested = Number(formData.amount),
    months = Number(formData.duration);
  let estimate = null,
    problem = "";
  if (selectedType) {
    if (
      selectedType.requires_collateral ||
      !["flat", "fixed", "reducing"].includes(
        selectedType.interest_type || "flat",
      )
    )
      problem =
        "Contact your cooperative to arrange a collateral or specialist review for this loan.";
    else if (
      formData.amount &&
      (requested < selectedType.min_amount ||
        requested > selectedType.max_amount)
    )
      problem = "Enter an amount within the loan limits.";
    else if (
      formData.duration &&
      (months < selectedType.min_duration_months ||
        months > selectedType.max_duration_months)
    )
      problem = "Select a term within the loan limits.";
    else if (requested && months)
      try {
        estimate = productQuote(requested, selectedType, months);
      } catch {
        problem =
          "Check the amount and duration. Enter no more than two decimal places.";
      }
  }
  const guarantors =
    Number(selectedType?.num_guarantors_required) ||
    (selectedType?.requires_guarantor ? 1 : 0);

  const steps = [
    { number: 1, title: "Loan details", icon: FileText },
    { number: 1.5, title: "Identity", icon: CheckCircle2 },
    { number: 2, title: "Applicant details", icon: Briefcase },
    {
      number: 3,
      title: guarantors === 2 ? "Guarantors" : "Guarantor",
      icon: Users,
    },
    { number: 4, title: "Funding", icon: CreditCard },
    { number: 5, title: "Review", icon: CheckCircle },
  ].filter((step) => step.number !== 3 || !selectedType || guarantors > 0);
  const index = steps.findIndex((step) => step.number === currentStep);
  const progress = ((index + 1) / steps.length) * 100;

  const validateStep = (step: number): boolean => {
    const newErrors: string[] = [];

    switch (step) {
      case 1:
        if (problem) newErrors.push(problem);
        if (!problem && formData.amount && formData.duration && !estimate)
          newErrors.push("Enter valid loan terms.");
        if (!formData.loanTypeId) newErrors.push("Please select a loan type");
        if (!formData.amount) newErrors.push("Please enter loan amount");
        if (!formData.duration)
          newErrors.push("Please select repayment period");
        if (!formData.purpose || formData.purpose.trim().length < 20)
          newErrors.push(
            "Please provide a detailed purpose (at least 20 characters)",
          );
        break;

      case 2:
        if (!formData.applicantAddress)
          newErrors.push("Please enter your address");
        if (!formData.employmentStatus)
          newErrors.push("Please select employment status");
        if (formData.employmentStatus === "employed" && !formData.employerName)
          newErrors.push("Please enter employer name");
        break;

      case 3:
        if (
          guarantors > 0 &&
          (!formData.guarantorNumber.trim() ||
            (guarantors === 2 && !formData.guarantor2Number.trim()))
        )
          newErrors.push("Enter a member number for each guarantor.");
        if (
          (selectedType?.requires_guarantor ||
            Number(selectedType?.num_guarantors_required) > 0) &&
          !formData.guarantorName
        )
          newErrors.push("Guarantor name is required");
        if (
          (selectedType?.requires_guarantor ||
            Number(selectedType?.num_guarantors_required) > 0 ||
            formData.guarantorPhone) &&
          (!formData.guarantorPhone || formData.guarantorPhone.length < 10)
        )
          newErrors.push("Valid guarantor phone number is required");
        if (
          guarantors === 2 &&
          (!formData.guarantor2Name.trim() ||
            formData.guarantor2Phone.replace(/\D/g, "").length < 10 ||
            formData.guarantor2Phone.replace(/\D/g, "") ===
              formData.guarantorPhone.replace(/\D/g, ""))
        )
          newErrors.push(
            "Enter a different second guarantor’s name and valid phone number.",
          );
        break;

      case 4:
        break;
      case 5:
        if (!formData.acceptTerms)
          newErrors.push("You must accept the terms and conditions");
        break;
    }

    setErrors(newErrors);
    if (newErrors.length)
      document
        .getElementById("loan-progress")
        ?.scrollIntoView({ block: "start" });
    return newErrors.length === 0;
  };

  const handleNext = async () => {
    if (currentStep === 1.5 && !identityReady) return;
    if (validateStep(currentStep)) {
      if (currentStep === 1) {
        setLoading(true);
        try {
          const result = await fetch("/api/member/loans/eligibility", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              loanTypeId: formData.loanTypeId,
              requestedAmount: requested,
              requestedDuration: months,
            }),
          });
          const data = await result.json();
          setEligibleLimit(
            Number.isFinite(Number(data.maxEligibleAmount))
              ? Number(data.maxEligibleAmount)
              : null,
          );
          if (!result.ok || !data.isEligible) {
            setErrors(
              data.failedChecks?.length
                ? data.failedChecks
                : [data.error || "Could not verify eligibility."],
            );
            document
              .getElementById("loan-progress")
              ?.scrollIntoView({ block: "start" });
            return;
          }
        } catch {
          setErrors([
            "Could not verify eligibility. Check your connection and try again.",
          ]);
          return;
        } finally {
          setLoading(false);
        }
      }
      if (currentStep === 1) setIdentityReady(false);
      setCurrentStep(steps[index + 1]?.number ?? currentStep);
      document
        .getElementById("loan-progress")
        ?.scrollIntoView({ block: "start" });
    }
  };

  const handleBack = () => {
    setIdentityReady(false);
    setCurrentStep(steps[index - 1]?.number ?? 1);
    setErrors([]);
    document
      .getElementById("loan-progress")
      ?.scrollIntoView({ block: "start" });
  };

  const handleSubmit = async () => {
    if (!estimate) {
      setErrors([problem || "Review your quote first."]);
      return;
    }
    if (!validateStep(5)) return;

    setLoading(true);
    setErrors([]);

    try {
      const res = await fetch("/api/member/loans/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          loanTypeId: formData.loanTypeId,
          quoteReference: estimate.reference,
          amount: formData.amount,
          duration: formData.duration,
          purpose: formData.purpose,
          applicantAddress: formData.applicantAddress,
          employmentStatus: formData.employmentStatus,
          employerName: formData.employerName,
          employerAddress: formData.employerAddress,
          monthlyIncome: formData.monthlyIncome,
          guarantorName: formData.guarantorName,
          ...(guarantors === 2
            ? {
                guarantor2Name: formData.guarantor2Name,
                guarantor2Phone: formData.guarantor2Phone,
              }
            : {}),
          guarantorPhone: formData.guarantorPhone,
          guarantorEmail: formData.guarantorEmail,
          guarantorAddress: formData.guarantorAddress,
          guarantorRelationship: formData.guarantorRelationship,
          guarantorOccupation: formData.guarantorOccupation,
          guarantorNumber: formData.guarantorNumber,
          guarantor2Number: formData.guarantor2Number,
          additionalNotes: formData.additionalNotes,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setErrors([data.error || "Failed to submit application"]);
        document
          .getElementById("loan-progress")
          ?.scrollIntoView({ block: "start" });
        return;
      }

      // Success
      if (onSuccess) {
        onSuccess();
      } else {
        router.push("/member/loans?success=true");
      }
    } catch (error) {
      setErrors([
        "An error occurred while submitting your application. Please try again.",
      ]);
    } finally {
      setLoading(false);
    }
  };

  const renderStep = () => {
    switch (currentStep) {
      case 1:
        return (
          <div className="space-y-4">
            {loanTypes.length > 1 && (
              <div className="space-y-2">
                <Label htmlFor="loanType">Loan type *</Label>
                <Select
                  value={formData.loanTypeId}
                  onValueChange={(value) =>
                    setFormData({
                      ...formData,
                      loanTypeId: value,
                      duration: "",
                      guarantorName: "",
                      guarantorPhone: "",
                      guarantorEmail: "",
                      guarantorAddress: "",
                      guarantorRelationship: "",
                      guarantorOccupation: "",
                      guarantorNumber: "",
                      guarantor2Number: "",
                      guarantor2Name: "",
                      guarantor2Phone: "",
                      acceptTerms: false,
                    })
                  }
                >
                  <SelectTrigger
                    className="w-full min-w-0 [&_span]:truncate"
                    id="loanType"
                  >
                    <SelectValue placeholder="Select loan type">
                      {selectedType?.name}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {loanTypes.map((type) => (
                      <SelectItem key={type.id} value={type.id}>
                        <div className="flex flex-col">
                          <span className="font-medium">{type.name}</span>
                          <span className="text-xs text-muted-foreground">
                            {type.interest_rate}% per year · ₦
                            {type.min_amount.toLocaleString()} - ₦
                            {type.max_amount.toLocaleString()}
                          </span>
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {selectedType && (
              <div className="space-y-2">
                {selectedType.description && (
                  <p className="whitespace-pre-wrap break-words text-sm text-slate-600">
                    {selectedType.description}
                  </p>
                )}
                <div className="rounded-xl bg-blue-50 p-3 text-sm text-[#062363]">
                  <p className="font-semibold">
                    {selectedType.interest_rate}% per year ·{" "}
                    {selectedType.interest_type === "reducing"
                      ? "Reducing balance"
                      : "Flat rate"}
                  </p>
                  <p className="mt-1 text-xs leading-5">
                    {selectedType.processing_fee_percent || 0}% one-time fee ·{" "}
                    {selectedType.min_duration_months}–
                    {selectedType.max_duration_months} months ·{" "}
                    {guarantors === 0
                      ? "No guarantor required"
                      : guarantors === 1
                        ? "One guarantor"
                        : "Two guarantors"}
                    {Number(selectedType.min_savings_percent) > 0
                      ? " · Minimum savings " +
                        selectedType.min_savings_percent +
                        "%"
                      : ""}
                  </p>
                </div>
              </div>
            )}
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="amount">Loan Amount (₦) *</Label>
                <Input
                  id="amount"
                  type="number"
                  placeholder="Enter amount"
                  value={formData.amount}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      amount: e.target.value,
                      acceptTerms: false,
                    })
                  }
                  min={selectedType?.min_amount}
                  max={selectedType?.max_amount}
                />
                {selectedType && (
                  <p className="text-xs text-muted-foreground">
                    Min: ₦{selectedType.min_amount.toLocaleString()} | Max: ₦
                    {selectedType.max_amount.toLocaleString()}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="duration">Repayment Period *</Label>
                <Select
                  value={formData.duration}
                  onValueChange={(value) =>
                    setFormData({
                      ...formData,
                      duration: value,
                      acceptTerms: false,
                    })
                  }
                >
                  <SelectTrigger id="duration">
                    <SelectValue placeholder="Select duration" />
                  </SelectTrigger>
                  <SelectContent>
                    {selectedType &&
                      Array.from(
                        {
                          length:
                            selectedType.max_duration_months -
                            selectedType.min_duration_months +
                            1,
                        },
                        (_, i) => selectedType.min_duration_months + i,
                      ).map((months) => (
                        <SelectItem key={months} value={months.toString()}>
                          {months} {months === 1 ? "month" : "months"}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {problem ? (
              <p
                role="alert"
                className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900"
              >
                {problem}
              </p>
            ) : estimate && selectedType ? (
              <LoanQuotePreview
                terms={selectedType}
                principal={requested}
                months={months}
              />
            ) : null}
            <div className="space-y-2">
              <Label htmlFor="purpose">
                Purpose of Loan * (Min 20 characters)
              </Label>
              <Textarea
                id="purpose"
                placeholder="Please explain why you need this loan..."
                value={formData.purpose}
                onChange={(e) =>
                  setFormData({ ...formData, purpose: e.target.value })
                }
                rows={4}
                maxLength={500}
              />
              <p className="text-xs text-muted-foreground">
                {formData.purpose.length}/500 characters
              </p>
            </div>
          </div>
        );

      case 2:
        return (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="address">Current Address *</Label>
              <Textarea
                id="address"
                placeholder="Enter your full address"
                value={formData.applicantAddress}
                onChange={(e) =>
                  setFormData({ ...formData, applicantAddress: e.target.value })
                }
                rows={3}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="employment">Employment Status *</Label>
              <Select
                value={formData.employmentStatus}
                onValueChange={(value) =>
                  setFormData({ ...formData, employmentStatus: value })
                }
              >
                <SelectTrigger id="employment">
                  <SelectValue placeholder="Select employment status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="employed">Employed</SelectItem>
                  <SelectItem value="self-employed">Self-Employed</SelectItem>
                  <SelectItem value="business-owner">Business Owner</SelectItem>
                  <SelectItem value="unemployed">Unemployed</SelectItem>
                  <SelectItem value="retired">Retired</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {(formData.employmentStatus === "employed" ||
              formData.employmentStatus === "self-employed") && (
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="employer">Employer/Business Name</Label>
                  <Input
                    id="employer"
                    placeholder="Enter employer name"
                    value={formData.employerName}
                    onChange={(e) =>
                      setFormData({ ...formData, employerName: e.target.value })
                    }
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="employerAddress">Employer Address</Label>
                  <Input
                    id="employerAddress"
                    placeholder="Enter employer address"
                    value={formData.employerAddress}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        employerAddress: e.target.value,
                      })
                    }
                  />
                </div>
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="income">Monthly Income (₦)</Label>
              <Input
                id="income"
                type="number"
                placeholder="Enter monthly income"
                value={formData.monthlyIncome}
                onChange={(e) =>
                  setFormData({ ...formData, monthlyIncome: e.target.value })
                }
              />
            </div>
          </div>
        );

      case 3:
        if (!guarantors)
          return (
            <p className="rounded-xl bg-blue-50 p-4 text-sm text-blue-900">
              This loan does not require a guarantor. Continue to funding
              details.
            </p>
          );
        return (
          <div className="space-y-4">
            <Alert>
              <Users className="h-4 w-4" />
              <AlertDescription>
                Ask each guarantor for permission first. Enter their cooperative
                member number and registered phone. They must respond in My
                loans.
              </AlertDescription>
            </Alert>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <label className="block text-sm">
                  Member number *
                  <Input
                    value={formData.guarantorNumber}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        guarantorNumber: e.target.value,
                      })
                    }
                  />
                </label>
                <Label htmlFor="guarantorName">Full Name *</Label>
                <Input
                  id="guarantorName"
                  placeholder="Enter guarantor's full name"
                  value={formData.guarantorName}
                  onChange={(e) =>
                    setFormData({ ...formData, guarantorName: e.target.value })
                  }
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="guarantorPhone">Phone Number *</Label>
                <Input
                  id="guarantorPhone"
                  type="tel"
                  placeholder="e.g., 08012345678"
                  value={formData.guarantorPhone}
                  onChange={(e) =>
                    setFormData({ ...formData, guarantorPhone: e.target.value })
                  }
                />
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="guarantorEmail">Email Address</Label>
                <Input
                  id="guarantorEmail"
                  type="email"
                  placeholder="guarantor@example.com"
                  value={formData.guarantorEmail}
                  onChange={(e) =>
                    setFormData({ ...formData, guarantorEmail: e.target.value })
                  }
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="guarantorRelationship">Relationship</Label>
                <Input
                  id="guarantorRelationship"
                  placeholder="e.g., Friend, Colleague"
                  value={formData.guarantorRelationship}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      guarantorRelationship: e.target.value,
                    })
                  }
                />
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="guarantorOccupation">Occupation</Label>
                <Input
                  id="guarantorOccupation"
                  placeholder="Enter occupation"
                  value={formData.guarantorOccupation}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      guarantorOccupation: e.target.value,
                    })
                  }
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="guarantorAddress">Address</Label>
                <Input
                  id="guarantorAddress"
                  placeholder="Enter address"
                  value={formData.guarantorAddress}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      guarantorAddress: e.target.value,
                    })
                  }
                />
              </div>
            </div>
            {guarantors === 2 && (
              <div className="grid gap-3 rounded-xl border p-3 sm:grid-cols-2">
                <label className="text-sm font-medium">
                  Second guarantor’s member number *
                  <Input
                    value={formData.guarantor2Number}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        guarantor2Number: e.target.value,
                      })
                    }
                  />
                  Second guarantor’s name
                  <Input
                    value={formData.guarantor2Name}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        guarantor2Name: e.target.value,
                      })
                    }
                  />
                </label>
                <label className="text-sm font-medium">
                  Second guarantor’s phone
                  <Input
                    type="tel"
                    value={formData.guarantor2Phone}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        guarantor2Phone: e.target.value,
                      })
                    }
                  />
                </label>
              </div>
            )}
          </div>
        );

      case 4:
        return (
          <div className="space-y-4">
            <Alert>
              <CreditCard className="h-4 w-4" />
              <AlertDescription>
                After approval, review and accept your offer. Once the
                cooperative authorises funding, the principal goes to your
                member wallet. Your first instalment falls one month after
                funding. Automatic payments are optional and require separate
                authorisation.
              </AlertDescription>
            </Alert>
            <div className="space-y-2">
              <Label htmlFor="additionalNotes">
                Additional Notes (Optional)
              </Label>
              <Textarea
                id="additionalNotes"
                placeholder="Any additional information you'd like to provide..."
                value={formData.additionalNotes}
                onChange={(e) =>
                  setFormData({ ...formData, additionalNotes: e.target.value })
                }
                rows={3}
              />
            </div>
          </div>
        );

      case 5:
        return (
          <div className="min-w-0 space-y-5 [&_[data-slot=select-trigger]]:max-w-full [&_[data-slot=card]]:min-w-0">
            <Alert>
              <CheckCircle2 className="h-4 w-4" />
              <AlertDescription>
                Please review your application carefully before submitting.
              </AlertDescription>
            </Alert>

            {/* Loan Details Summary */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Loan Details</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Loan Type:</span>
                  <span className="font-medium">{selectedType?.name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Amount:</span>
                  <span className="font-medium">
                    ₦{Number(formData.amount).toLocaleString()}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Duration:</span>
                  <span className="font-medium">
                    {formData.duration} months
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Interest Rate:</span>
                  <span className="font-medium">
                    {selectedType?.interest_rate}% p.a.
                  </span>
                </div>
              </CardContent>
            </Card>

            {estimate && selectedType && (
              <LoanQuotePreview
                terms={selectedType}
                principal={requested}
                months={months}
              />
            )}
            {/* Personal Details Summary */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  Personal Information
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Applicant:</span>
                  <span className="font-medium">{memberName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Employment:</span>
                  <span className="font-medium capitalize">
                    {formData.employmentStatus}
                  </span>
                </div>
              </CardContent>
            </Card>

            {guarantors > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Guarantor</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Name:</span>
                    <span className="font-medium">
                      {formData.guarantorName}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Phone:</span>
                    <span className="font-medium">
                      {formData.guarantorPhone}
                    </span>
                  </div>
                  {guarantors === 2 && (
                    <p>
                      Second guarantor · {formData.guarantor2Name} ·{" "}
                      {formData.guarantor2Phone}
                    </p>
                  )}
                </CardContent>
              </Card>
            )}

            {/* Terms and Conditions */}
            <div className="flex items-start gap-3 p-4 rounded-lg border bg-muted/30">
              <Checkbox
                id="terms"
                checked={formData.acceptTerms}
                onCheckedChange={(checked) =>
                  setFormData({ ...formData, acceptTerms: checked === true })
                }
              />
              <label
                htmlFor="terms"
                className="text-sm leading-relaxed cursor-pointer"
              >
                I confirm that these details are accurate and agree to submit
                them for credit review. I will review the final offer
                separately. This application does not authorise a wallet
                deduction.
              </label>
            </div>
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <Card
        id="loan-progress"
        className="rounded-2xl border-blue-100 bg-blue-50/50 py-4"
      >
        <CardContent className="px-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-[#062363]">
                {selectedType?.name || "Loan application"}
              </h3>
              <Badge variant="secondary">
                Step {index + 1} of {steps.length}
              </Badge>
            </div>
            <Progress value={progress} className="h-2" />
            <div className="flex justify-between gap-2">
              {steps.map((step) => {
                const Icon = step.icon;
                const isComplete = step.number < currentStep;
                const isCurrent = step.number === currentStep;

                return (
                  <div
                    key={step.number}
                    className="flex flex-col items-center gap-1 flex-1"
                  >
                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center border-2 ${
                        isComplete
                          ? "bg-primary border-primary text-primary-foreground"
                          : isCurrent
                            ? "border-primary text-primary"
                            : "border-muted-foreground/20 text-muted-foreground"
                      }`}
                    >
                      {isComplete ? (
                        <CheckCircle className="h-4 w-4" />
                      ) : (
                        <Icon className="h-4 w-4" />
                      )}
                    </div>
                    <span className="text-xs text-center hidden sm:block">
                      {step.title}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Errors Display */}
      {errors.length > 0 && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            <ul className="list-disc list-inside space-y-1">
              {errors.map((error, idx) => (
                <li key={idx}>{error}</li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      )}

      {/* Form Card */}
      <Card>
        <CardHeader>
          <CardTitle>{steps[index]?.title}</CardTitle>
          <CardDescription>
            {currentStep === 1 &&
              "Provide details about the loan you're applying for"}
            {currentStep === 1.5 &&
              "Confirm your identity before sharing your financial details."}
            {currentStep === 2 &&
              "Tell us about your employment and financial situation"}
            {currentStep === 3 && "Provide guarantor information"}
            {currentStep === 4 && "How you receive and repay the loan"}
            {currentStep === 5 && "Review and submit your application"}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {currentStep === 1.5 && eligibleLimit !== null && (
            <p className="mb-4 rounded-xl bg-blue-50 px-4 py-3 text-sm leading-6 text-blue-950">
              Your current borrowing limit is{" "}
              <strong>₦{eligibleLimit.toLocaleString("en-NG")}</strong>. The
              cooperative will review affordability before making a decision.
            </p>
          )}
          {currentStep === 3 && Number(selectedType?.guarantee_limit) > 0 && (
            <p className="mb-3 text-sm">
              Each guarantor’s total commitments, including this loan, must stay
              within ₦
              {Number(selectedType?.guarantee_limit).toLocaleString("en-NG")}.
            </p>
          )}
          {currentStep === 1.5 ? (
            <Identity onReady={setIdentityReady} />
          ) : (
            renderStep()
          )}
          {currentStep === 1 && selectedType && (
            <div className="mt-4 rounded-lg bg-slate-50 p-3 text-xs text-slate-600 leading-6">
              Minimum membership · {selectedType.membership_months || 0} months
              <br />
              Minimum savings · ₦
              {Number(selectedType.savings_floor || 0).toLocaleString("en-NG")}
              {Number(selectedType.savings_multiple) > 0 && (
                <>
                  {" "}
                  · Limit {selectedType.savings_multiple}× savings less
                  outstanding debt
                </>
              )}
              <br />
              Open loans allowed · {selectedType.open_limit || 1} · Grace period
              · {selectedType.grace_days || 0} days
            </div>
          )}
        </CardContent>
        <CardFooter className="flex flex-wrap justify-between gap-3">
          <Button
            onClick={handleBack}
            variant="outline"
            disabled={currentStep === 1 || loading}
          >
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back
          </Button>

          {index < steps.length - 1 ? (
            <Button
              onClick={handleNext}
              disabled={loading || (currentStep === 1.5 && !identityReady)}
            >
              {currentStep === 1
                ? loading
                  ? "Checking…"
                  : "Check eligibility"
                : "Next"}
              <ArrowRight className="h-4 w-4 ml-2" />
            </Button>
          ) : (
            <Button
              onClick={handleSubmit}
              disabled={loading || !formData.acceptTerms}
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Submitting...
                </>
              ) : (
                <>
                  <CheckCircle className="h-4 w-4 mr-2" />
                  Submit Application
                </>
              )}
            </Button>
          )}
        </CardFooter>
      </Card>
    </div>
  );
}
