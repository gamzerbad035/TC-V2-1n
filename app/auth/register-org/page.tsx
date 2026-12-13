"use client";
import {
  CAC_AUTHORITY,
  CAC_LIMIT_MESSAGE,
  cacFilesError,
  cacNumber,
  namesCacAuthority,
  cacType,
  cacTypes,
  type CacFiles,
} from "@/lib/cac-registration";
import { CacDocuments } from "@/components/auth/cac-documents";
import { useTurnstile } from "@/components/auth/turnstile";
import { registrationProfile } from "@/lib/cooperative-profile";

import type React from "react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Alert, AlertDescription } from "@/components/ui/alert";
import Link from "next/link";
import { validCooperativeSubdomain } from "@/lib/cooperative-domain-policy";
import { useEffect, useState } from "react";
import { SiteHeader } from "@/components/landing/site-header";
import { SiteFooter } from "@/components/landing/site-footer";
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Loader2,
} from "lucide-react";

import {
  SUBSCRIPTION_PLANS,
  type SubscriptionPlan,
} from "@/lib/utils/subscription";
import { PlanSelector } from "@/components/subscription/plan-selector";
import { validatePassword, validateAge } from "@/lib/utils/validation";
import { toast } from "sonner";

export default function RegisterOrgPage() {
  const bot = useTurnstile("signup");
  const [resendAt, setResendAt] = useState(0);
  const [codeSentTo, setCodeSentTo] = useState("");
  const [emailCode, setEmailCode] = useState("");
  const [verifiedEmail, setVerifiedEmail] = useState("");
  const [documents, setDocuments] = useState<CacFiles>({});
  const [currentStep, setCurrentStep] = useState(1);
  const [formData, setFormData] = useState({
    // Step 1: Subscription Plan Selection
    selectedPlan: "standard_annual" as SubscriptionPlan, // Default to most popular
    billingCycle: "annual" as const,

    // Step 2: Cooperative Profile
    orgName: "",
    portalSubdomain: "",
    orgType: "",
    yearEstablished: "",
    primarySector: "",

    // Step 3: Legal & Contact Information
    registrationType: "",
    registrationNumber: "",
    issuingAuthority: "",
    dateOfRegistration: "",
    officialEmail: "",
    officialPhone: "",
    street: "",
    city: "",
    lga: "",
    state: "",
    country: "Nigeria",

    // Step 4: Primary Admin Details
    adminName: "",
    adminRole: "",
    adminEmail: "",
    adminPhone: "",
    adminDateOfBirth: "",
    password: "",
    confirmPassword: "",
    receivingAccountConsent: false,
  });

  useEffect(() => {
    if (codeSentTo) document.getElementById("registration-code")?.focus();
  }, [codeSentTo]);

  useEffect(() => {
    const plan = new URL(window.location.href).searchParams.get("plan");
    if (plan && Object.hasOwn(SUBSCRIPTION_PLANS, plan))
      setFormData((previous) => ({
        ...previous,
        selectedPlan: plan as SubscriptionPlan,
      }));
  }, []);

  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const handleChange = (field: string, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const cac = cacType(formData.registrationType);
  const number = cac && cacNumber(cac, formData.registrationNumber);
  const numberHelp =
    cac &&
    `Enter up to 12 digits from your certificate, with or without ${cac.prefix}.`;

  const validateStep = (step: number): boolean => {
    setError(null);

    if (step === 1) {
      if (!formData.selectedPlan) {
        setError("Please select a subscription plan");
        return false;
      }
      // Validate that selected plan is a valid option
      const validPlans = [
        "trial",
        "basic_monthly",
        "basic_annual",
        "standard_monthly",
        "standard_annual",
        "premium_monthly",
        "premium_annual",
      ];
      if (!validPlans.includes(formData.selectedPlan)) {
        setError(
          "The selected subscription plan is invalid. Please choose a valid plan.",
        );
        return false;
      }
    } else if (step === 2) {
      if (!validCooperativeSubdomain(formData.portalSubdomain)) {
        setError(
          "Choose a cooperative address using 3–40 lowercase letters, numbers or hyphens, starting with a letter.",
        );
        return false;
      }
      if (
        ![
          formData.orgName,
          formData.orgType,
          formData.yearEstablished,
          formData.primarySector,
        ].every((value) => value.trim())
      ) {
        setError("Please fill in all required fields");
        return false;
      }
    } else if (step === 3) {
      if (!cac && namesCacAuthority(formData.issuingAuthority)) {
        setError(
          "For CAC registration, select Business Name or Limited Company.",
        );
        return false;
      }
      if (cac && !number) {
        setError(numberHelp);
        document.getElementById("registrationNumber")?.focus();
        return false;
      }
      if (
        ![
          formData.registrationType,
          formData.registrationNumber,
          formData.issuingAuthority,
          formData.dateOfRegistration,
          formData.officialEmail,
          formData.officialPhone,
          formData.street,
          formData.city,
          formData.lga,
          formData.state,
          formData.country,
        ].every((value) => value.trim())
      ) {
        setError("Please fill in all required fields");
        return false;
      }
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(formData.officialEmail)) {
        setError("Please enter a valid email address");
        return false;
      }
    } else if (step === 4) {
      const issue = cac && cacFilesError(cac, documents);
      if (issue) {
        setError(issue);
        return false;
      }
      if (
        !formData.adminName ||
        !formData.adminRole ||
        !formData.adminPhone ||
        !formData.adminEmail ||
        !formData.adminDateOfBirth ||
        !formData.password ||
        !formData.confirmPassword
      ) {
        setError("Please fill in all required fields");
        return false;
      }

      // Validate age (must be 18+)
      const ageValidation = validateAge(formData.adminDateOfBirth);
      if (!ageValidation.isValid) {
        setError(ageValidation.error || "Invalid date of birth");
        return false;
      }

      if (formData.password !== formData.confirmPassword) {
        setError("Passwords do not match");
        return false;
      }

      // Validate strong password
      const passwordValidation = validatePassword(formData.password);
      if (!passwordValidation.isValid) {
        setError(passwordValidation.error || "Invalid password");
        return false;
      }
    }

    return true;
  };

  async function sendCode() {
    if (!bot.ready) {
      setError("Complete the security check to continue.");
      return false;
    }
    const email = formData.adminEmail.trim().toLowerCase();
    const response = await fetch("/api/cooperative/registration-email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "send",
        email,
        turnstileToken: bot.token,
      }),
    }).finally(bot.reset);
    const value = await response.json();
    if (!response.ok) throw Error(value.error || "The code could not be sent.");
    setCodeSentTo(email);
    setEmailCode("");
    setResendAt(Date.now() + 60000);
    return true;
  }
  const handleNext = async () => {
    if (isLoading || !validateStep(currentStep)) return;
    setError(null);
    if (currentStep === 2) {
      setIsLoading(true);
      try {
        const response = await fetch(
          "/api/cooperative/subdomain?name=" +
            encodeURIComponent(formData.portalSubdomain),
        );
        const result = await response.json();
        if (!response.ok || !result.available) {
          setError(
            result.error || "That address is already reserved. Choose another.",
          );
          return;
        }
      } catch {
        setError("Address availability could not be checked. Please retry.");
        return;
      } finally {
        setIsLoading(false);
      }
    }
    setCurrentStep((prev) => Math.min(prev + 1, 5));
  };

  const handlePrevious = () => {
    bot.reset();
    setError(null);
    setCurrentStep((prev) => Math.max(prev - 1, 1));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (currentStep < 5) {
      await handleNext();
      return;
    }

    if (isLoading || ![1, 2, 3, 4].every(validateStep)) return;
    const profile = registrationProfile(formData);
    if (!profile.success) {
      setError(
        profile.error.issues
          .map((issue) => `${issue.path.join(" ")}: ${issue.message}`)
          .join(". "),
      );
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const email = formData.adminEmail.trim().toLowerCase();
      if (currentStep !== 5) return;
      if (verifiedEmail !== email) {
        if (codeSentTo !== email) {
          await sendCode();
          return;
        }
        if (!/^\d{6}$/.test(emailCode))
          throw Error("Enter the six-digit verification code.");
        if (formData.selectedPlan === "trial") {
          if (!formData.receivingAccountConsent)
            throw Error(
              "Authorize receiving-account setup to start your trial.",
            );
          if (!bot.ready)
            throw Error("Complete the security check to continue.");
        }
        const response = await fetch("/api/cooperative/registration-email", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "verify", email, code: emailCode }),
        });
        const value = await response.json();
        if (!response.ok)
          throw Error(value.error || "The code could not be verified.");
        setVerifiedEmail(email);
        setEmailCode("");
        if (formData.selectedPlan !== "trial") return;
      }
      if (!formData.receivingAccountConsent)
        throw Error("Authorize receiving-account setup to continue.");
      if (!bot.ready) throw Error("Complete the security check to continue.");
      // Build full address
      const fullAddress = [
        formData.street,
        formData.city,
        formData.lga,
        formData.state,
        formData.country,
      ]
        .filter(Boolean)
        .join(", ");

      const payload = JSON.stringify({
        ...formData,
        registrationNumber: number ?? formData.registrationNumber,
        turnstileToken: bot.token,
        subscriptionPlan: formData.selectedPlan,
        address: fullAddress,
      });
      const upload = new FormData();
      if (cac) {
        upload.set("payload", payload);
        for (const { kind } of cac.documents) {
          const file = documents[kind];
          if (file) upload.set(kind, file, kind);
        }
      }
      const response = await fetch("/api/cooperative/register", {
        method: "POST",
        headers: cac ? undefined : { "Content-Type": "application/json" },
        body: cac ? upload : payload,
      }).finally(bot.reset);
      if (response.status === 413) {
        setCurrentStep(4);
        throw new Error(CAC_LIMIT_MESSAGE);
      }
      const data = await response.json();

      if (!response.ok) {
        // Handle specific error codes with user-friendly messages
        let errorMessage = data.error || "Registration failed";

        if (data.code === "CAC_DOCUMENTS_INVALID") setCurrentStep(4);
        if (data.code === "EMAIL_VERIFICATION_REQUIRED") {
          setVerifiedEmail("");
          setCodeSentTo("");
          setEmailCode("");
        }
        if (data.code === "INVALID_PLAN") {
          errorMessage = `Invalid subscription plan selected. ${data.suggestions ? data.suggestions.join(" ") : "Please select a valid plan."}`;
        } else if (data.code === "VALIDATION_ERROR" && data.errors) {
          errorMessage = data.errors
            .map((e: { message: string }) => e.message)
            .join(". ");
        }

        throw new Error(errorMessage);
      }

      try {
        sessionStorage.setItem("trustcoop-registration-id", data.cooperativeId);
      } catch {}
      if (data.checkoutUrl) {
        const checkout = new URL(data.checkoutUrl);
        if (
          checkout.protocol !== "https:" ||
          checkout.hostname !== "checkout.paystack.com"
        )
          throw Error(
            "Registration saved, but checkout could not be opened. Contact support with your Cooperative ID; do not register again.",
          );
        window.location.assign(checkout.href);
        return;
      }
      if (data.statusUrl) {
        window.location.assign(data.statusUrl);
        return;
      }
      throw Error(
        `Registration saved. Contact support with Cooperative ID ${data.cooperativeId} to resume checkout; do not register again.`,
      );
    } catch (error: unknown) {
      const errorMessage =
        error instanceof Error
          ? error.message
          : "An error occurred during registration. Please contact support.";

      setError(errorMessage);
      toast.error("Registration failed", {
        description:
          errorMessage.slice(0, 100) + (errorMessage.length > 100 ? "..." : ""),
      });
    } finally {
      setIsLoading(false);
    }
  };

  // Get selected plan details
  const selectedPlanDetails = SUBSCRIPTION_PLANS[formData.selectedPlan];

  return (
    <div className="min-h-screen w-full bg-muted/40">
      <SiteHeader />
      <div className="mx-auto w-full max-w-3xl px-4 py-12 sm:px-6 md:py-16">
        <div className="mb-8 text-center">
          <p className="text-sm font-medium uppercase tracking-wider text-primary">
            Get started
          </p>
          <h1 className="mt-2 text-balance text-3xl font-semibold tracking-tight text-foreground">
            Set up your cooperative on CoovantaOS
          </h1>
        </div>

        <Card className="shadow-sm">
          <CardHeader>
            <CardTitle className="text-2xl">
              Register Your Cooperative
            </CardTitle>
            <CardDescription>
              Create your account in five simple steps
            </CardDescription>

            {/* Registration steps */}
            <div className="mt-6 flex items-center justify-between">
              {[1, 2, 3, 4, 5].map((step) => (
                <div key={step} className="flex flex-1 items-center">
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-full font-semibold ${
                      currentStep === step
                        ? "bg-primary text-primary-foreground"
                        : currentStep > step
                          ? "bg-primary/20 text-primary"
                          : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {step}
                  </div>
                  {step < 5 && (
                    <div
                      className={`h-1 flex-1 ${currentStep > step ? "bg-primary/20" : "bg-muted"}`}
                    />
                  )}
                </div>
              ))}
            </div>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit}>
              {currentStep === 5 && (
                <div className="space-y-6 py-4">
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                    <CheckCircle2 className="h-7 w-7" />
                  </div>
                  <div className="text-center">
                    <h2 className="text-xl font-semibold">
                      {verifiedEmail ===
                      formData.adminEmail.trim().toLowerCase()
                        ? "Email verified"
                        : "Verify your email"}
                    </h2>
                    <p className="mt-2 text-sm text-muted-foreground">
                      {verifiedEmail ===
                      formData.adminEmail.trim().toLowerCase()
                        ? "Your email is confirmed. You’re ready to complete registration."
                        : codeSentTo ===
                            formData.adminEmail.trim().toLowerCase()
                          ? `We sent a six-digit code to ${codeSentTo}.`
                          : bot.field
                            ? `Complete the security check, then request a verification code for ${formData.adminEmail}.`
                            : `Request a verification code for ${formData.adminEmail}.`}
                    </p>
                  </div>
                  {verifiedEmail !==
                  formData.adminEmail.trim().toLowerCase() ? (
                    <div className="mx-auto max-w-sm space-y-4">
                      {codeSentTo ===
                        formData.adminEmail.trim().toLowerCase() && (
                        <>
                          <Label htmlFor="registration-code">
                            Verification code
                          </Label>
                          <Input
                            id="registration-code"
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            maxLength={6}
                            value={emailCode}
                            onChange={(e) =>
                              setEmailCode(e.target.value.replace(/\D/g, ""))
                            }
                            className="h-14 text-center text-2xl tracking-[0.4em]"
                          />
                          <p className="text-center text-xs text-muted-foreground">
                            The code is valid for 10 minutes.
                          </p>
                          <Button
                            type="button"
                            variant="ghost"
                            className="w-full"
                            disabled={isLoading}
                            onClick={async () => {
                              if (Date.now() < resendAt) {
                                setError(
                                  "Please wait a minute before requesting another code.",
                                );
                                return;
                              }
                              setIsLoading(true);
                              setError(null);
                              try {
                                if (await sendCode())
                                  toast.success("A new code has been sent.");
                              } catch (e) {
                                setError(
                                  e instanceof Error
                                    ? e.message
                                    : "Please retry.",
                                );
                              } finally {
                                setIsLoading(false);
                              }
                            }}
                          >
                            Resend code
                          </Button>
                        </>
                      )}
                    </div>
                  ) : (
                    <div className="rounded-xl border bg-muted/40 p-5">
                      <p className="font-medium">{formData.orgName}</p>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {formData.adminEmail}
                      </p>
                      <p className="mt-3 text-sm">
                        {SUBSCRIPTION_PLANS[formData.selectedPlan].name}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* Step 1: Subscription Plan Selection */}
              {currentStep === 1 && (
                <div className="space-y-6">
                  <div>
                    <h3 className="font-semibold text-foreground text-lg">
                      Step 1: Choose Your Subscription Plan
                    </h3>
                    <p className="text-sm text-muted-foreground mt-1">
                      Start by selecting the plan that best fits your
                      cooperative's needs. You can upgrade anytime.
                    </p>
                  </div>

                  <PlanSelector
                    selectedPlan={formData.selectedPlan}
                    onPlanChange={(plan) => handleChange("selectedPlan", plan)}
                    showTrial={true}
                  />

                  {formData.selectedPlan === "trial" && (
                    <Alert className="border-blue-200 bg-blue-50">
                      <AlertCircle className="h-4 w-4 text-blue-600" />
                      <AlertDescription className="text-sm text-blue-800">
                        Your seven-day trial starts as soon as you verify your
                        email. No payment required.
                      </AlertDescription>
                    </Alert>
                  )}
                </div>
              )}

              {/* Step 2: Cooperative Profile */}
              {currentStep === 2 && (
                <div className="space-y-4">
                  <p className="text-sm text-muted-foreground">
                    All profile fields are required. After registration, only
                    CoovantaOS administrators can make corrections.
                  </p>
                  <h3 className="font-semibold text-foreground">
                    Step 2: Cooperative Profile
                  </h3>
                  <div className="grid gap-4">
                    <div className="grid gap-2 sm:col-span-2">
                      <Label htmlFor="portalSubdomain">
                        Cooperative website address *
                      </Label>
                      <div className="flex min-w-0 items-center rounded-md border bg-background focus-within:ring-2 focus-within:ring-ring">
                        <Input
                          id="portalSubdomain"
                          required
                          minLength={3}
                          maxLength={40}
                          autoCapitalize="none"
                          autoComplete="off"
                          spellCheck={false}
                          placeholder="unity"
                          value={formData.portalSubdomain}
                          onChange={(e) =>
                            handleChange(
                              "portalSubdomain",
                              e.target.value.toLowerCase(),
                            )
                          }
                          className="min-w-0 border-0 shadow-none focus-visible:ring-0"
                        />
                        <span className="shrink-0 pr-3 text-xs text-muted-foreground sm:text-sm">
                          .coovantaos.com.ng
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Your administrator, members and staff will use this
                        address when your account is active.
                      </p>
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="orgName">
                        Cooperative/Organization Name{" "}
                        <span className="text-destructive">*</span>
                      </Label>
                      <Input
                        id="orgName"
                        placeholder="e.g., Staff Marketplace Cooperative Society"
                        required
                        value={formData.orgName}
                        onChange={(e) =>
                          handleChange("orgName", e.target.value)
                        }
                      />
                    </div>

                    <div className="grid gap-2">
                      <Label htmlFor="orgType">
                        Organization Type{" "}
                        <span className="text-destructive">*</span>
                      </Label>
                      <Select
                        value={formData.orgType}
                        onValueChange={(value) =>
                          handleChange("orgType", value)
                        }
                      >
                        <SelectTrigger id="orgType">
                          <SelectValue placeholder="Select organization type" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="staff">
                            Staff Cooperative
                          </SelectItem>
                          <SelectItem value="market">
                            Market Cooperative
                          </SelectItem>
                          <SelectItem value="trade">
                            Trade/Artisan Cooperative
                          </SelectItem>
                          <SelectItem value="others">Others</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="grid gap-4 md:grid-cols-2">
                      <div className="grid gap-2">
                        <Label htmlFor="yearEstablished">
                          Year of Establishment *
                        </Label>
                        <Input
                          id="yearEstablished"
                          required
                          type="number"
                          placeholder="e.g., 2015"
                          min="1900"
                          max={new Date().getFullYear()}
                          value={formData.yearEstablished}
                          onChange={(e) =>
                            handleChange("yearEstablished", e.target.value)
                          }
                        />
                      </div>
                      <div className="grid gap-2">
                        <Label htmlFor="primarySector">Primary Sector *</Label>
                        <Input
                          id="primarySector"
                          required
                          placeholder="e.g., Agriculture, Finance"
                          value={formData.primarySector}
                          onChange={(e) =>
                            handleChange("primarySector", e.target.value)
                          }
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Step 3: Legal & Contact Information */}
              {currentStep === 3 && (
                <div className="space-y-4">
                  <h3 className="font-semibold text-foreground">
                    Step 3: Legal & Contact Information
                  </h3>
                  <div className="grid gap-4">
                    <div className="grid gap-2">
                      <Label htmlFor="registrationType">
                        Registration Type{" "}
                        <span className="text-destructive">*</span>
                      </Label>
                      <Select
                        value={formData.registrationType}
                        onValueChange={(value) => {
                          if (!value || value === formData.registrationType)
                            return;
                          setError(null);
                          setDocuments({});
                          setFormData((prev) => ({
                            ...prev,
                            registrationType: value,
                            registrationNumber: "",
                            issuingAuthority: cacType(value)
                              ? CAC_AUTHORITY
                              : "",
                          }));
                        }}
                      >
                        <SelectTrigger
                          id="registrationType"
                          className="w-full whitespace-normal text-left data-[size=default]:h-auto data-[size=default]:min-h-9"
                        >
                          <SelectValue placeholder="Select registration type" />
                        </SelectTrigger>
                        <SelectContent>
                          {Object.entries(cacTypes).map(([key, type]) => (
                            <SelectItem key={key} value={key}>
                              {type.label}
                            </SelectItem>
                          ))}
                          <SelectItem value="state">
                            State Cooperative Ministry
                          </SelectItem>
                          <SelectItem value="union">
                            Union/Association
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="grid gap-4 md:grid-cols-2">
                      <div className="grid gap-2">
                        <Label htmlFor="registrationNumber">
                          {cac ? `${cac.prefix} Number` : "Registration Number"}{" "}
                          *
                        </Label>
                        <Input
                          id="registrationNumber"
                          required
                          placeholder={
                            cac
                              ? `e.g. ${cac.prefix}123456`
                              : "As shown on the certificate"
                          }
                          aria-describedby={cac ? "cac-hint" : undefined}
                          aria-invalid={
                            !!(cac && formData.registrationNumber && !number)
                          }
                          value={formData.registrationNumber}
                          onChange={(e) =>
                            handleChange("registrationNumber", e.target.value)
                          }
                        />
                      </div>
                      <div className="grid gap-2">
                        <Label htmlFor="issuingAuthority">
                          Issuing Authority *
                        </Label>
                        <Input
                          id="issuingAuthority"
                          required
                          readOnly={!!cac}
                          placeholder="e.g. Ministry of Commerce"
                          value={formData.issuingAuthority}
                          onChange={(e) =>
                            handleChange("issuingAuthority", e.target.value)
                          }
                        />
                      </div>
                    </div>

                    {cac && (
                      <div
                        id="cac-hint"
                        className="space-y-1 rounded-lg bg-muted/50 p-3 text-sm"
                      >
                        <p
                          aria-live="polite"
                          className={
                            formData.registrationNumber && !number
                              ? "text-destructive"
                              : "font-medium break-all"
                          }
                        >
                          {number
                            ? `${number} · Format accepted. Super Admin will check the registry.`
                            : numberHelp}
                        </p>
                        <p className="text-muted-foreground">
                          In Step 4, attach{" "}
                          {cac.prefix === "BN"
                            ? "your CAC certificate only."
                            : "your Certificate of Incorporation, CAC Status Report and MEMART."}
                        </p>
                      </div>
                    )}

                    <div className="grid gap-4 md:grid-cols-2">
                      <div className="grid gap-2">
                        <Label htmlFor="dateOfRegistration">
                          Registration date *
                        </Label>
                        <Input
                          id="dateOfRegistration"
                          type="date"
                          required
                          value={formData.dateOfRegistration}
                          onChange={(event) =>
                            handleChange(
                              "dateOfRegistration",
                              event.target.value,
                            )
                          }
                        />
                      </div>
                      <div className="grid gap-2">
                        <Label htmlFor="country">Country *</Label>
                        <Input
                          id="country"
                          required
                          value={formData.country}
                          onChange={(event) =>
                            handleChange("country", event.target.value)
                          }
                        />
                      </div>
                    </div>
                    <div className="grid gap-4 md:grid-cols-2">
                      <div className="grid gap-2">
                        <Label htmlFor="officialEmail">
                          Official Email{" "}
                          <span className="text-destructive">*</span>
                        </Label>
                        <Input
                          id="officialEmail"
                          type="email"
                          placeholder="e.g., info@yourcooperative.com"
                          required
                          value={formData.officialEmail}
                          onChange={(e) =>
                            handleChange("officialEmail", e.target.value)
                          }
                        />
                      </div>
                      <div className="grid gap-2">
                        <Label htmlFor="officialPhone">
                          Official Phone{" "}
                          <span className="text-destructive">*</span>
                        </Label>
                        <Input
                          id="officialPhone"
                          type="tel"
                          placeholder="e.g., 08012345678"
                          required
                          value={formData.officialPhone}
                          onChange={(e) =>
                            handleChange("officialPhone", e.target.value)
                          }
                        />
                      </div>
                    </div>

                    <div className="grid gap-2">
                      <Label htmlFor="street">Street Address *</Label>
                      <Input
                        id="street"
                        required
                        placeholder="e.g., 123 Main Street"
                        value={formData.street}
                        onChange={(e) => handleChange("street", e.target.value)}
                      />
                    </div>

                    <div className="grid gap-4 md:grid-cols-2">
                      <div className="grid gap-2">
                        <Label htmlFor="city">City *</Label>
                        <Input
                          id="city"
                          required
                          placeholder="e.g., Lagos"
                          value={formData.city}
                          onChange={(e) => handleChange("city", e.target.value)}
                        />
                      </div>
                      <div className="grid gap-2">
                        <Label htmlFor="lga">LGA *</Label>
                        <Input
                          id="lga"
                          required
                          placeholder="e.g., Ikeja"
                          value={formData.lga}
                          onChange={(e) => handleChange("lga", e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="grid gap-2">
                      <Label htmlFor="state">State *</Label>
                      <Input
                        id="state"
                        required
                        placeholder="e.g., Lagos State"
                        value={formData.state}
                        onChange={(e) => handleChange("state", e.target.value)}
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Step 4: Primary Admin Details */}
              {currentStep === 4 && (
                <div className="space-y-4">
                  <h3 className="font-semibold text-foreground">
                    Step 4:{" "}
                    {cac
                      ? "CAC Documents & Primary Admin"
                      : "Primary Admin Details"}
                  </h3>
                  {cac && number && (
                    <>
                      <CacDocuments
                        type={cac}
                        number={number}
                        files={documents}
                        onChange={(files) => {
                          setError(null);
                          setDocuments(files);
                        }}
                      />
                      <h4 className="pt-2 font-semibold">
                        Primary Admin Details
                      </h4>
                    </>
                  )}
                  <div className="grid gap-4">
                    <div className="grid gap-4 md:grid-cols-2">
                      <div className="grid gap-2">
                        <Label htmlFor="adminName">
                          Full Name <span className="text-destructive">*</span>
                        </Label>
                        <Input
                          id="adminName"
                          placeholder="e.g., John Doe"
                          required
                          value={formData.adminName}
                          onChange={(e) =>
                            handleChange("adminName", e.target.value)
                          }
                        />
                      </div>
                      <div className="grid gap-2">
                        <Label htmlFor="adminRole">Role/Position *</Label>
                        <Input
                          id="adminRole"
                          required
                          placeholder="e.g., President, Secretary"
                          value={formData.adminRole}
                          onChange={(e) =>
                            handleChange("adminRole", e.target.value)
                          }
                        />
                      </div>
                    </div>

                    <div className="grid gap-4 md:grid-cols-2">
                      <div className="grid gap-2">
                        <Label htmlFor="adminEmail">
                          Email Address{" "}
                          <span className="text-destructive">*</span>
                        </Label>
                        <Input
                          id="adminEmail"
                          type="email"
                          placeholder="e.g., john@example.com"
                          required
                          value={formData.adminEmail}
                          onChange={(e) =>
                            handleChange("adminEmail", e.target.value)
                          }
                        />
                      </div>
                      <div className="grid gap-2">
                        <Label htmlFor="adminPhone">Phone Number *</Label>
                        <Input
                          id="adminPhone"
                          required
                          type="tel"
                          placeholder="e.g., 08012345678"
                          value={formData.adminPhone}
                          onChange={(e) =>
                            handleChange("adminPhone", e.target.value)
                          }
                        />
                      </div>
                    </div>

                    <div className="grid gap-2">
                      <Label htmlFor="adminDateOfBirth">
                        Date of Birth{" "}
                        <span className="text-destructive">*</span>
                      </Label>
                      <Input
                        id="adminDateOfBirth"
                        type="date"
                        required
                        max={
                          new Date(
                            new Date().setFullYear(
                              new Date().getFullYear() - 18,
                            ),
                          )
                            .toISOString()
                            .split("T")[0]
                        }
                        value={formData.adminDateOfBirth}
                        onChange={(e) =>
                          handleChange("adminDateOfBirth", e.target.value)
                        }
                      />
                      <p className="text-xs text-muted-foreground">
                        You must be at least 18 years old to register
                      </p>
                    </div>

                    <div className="grid gap-4 md:grid-cols-2">
                      <div className="grid gap-2">
                        <Label htmlFor="password">
                          Password <span className="text-destructive">*</span>
                        </Label>
                        <Input
                          id="password"
                          type="password"
                          placeholder="Min. 8 characters, include uppercase, number & symbol"
                          required
                          value={formData.password}
                          onChange={(e) =>
                            handleChange("password", e.target.value)
                          }
                        />
                        <p className="text-xs text-muted-foreground">
                          Must include: uppercase, lowercase, number, and
                          special character
                        </p>
                      </div>
                      <div className="grid gap-2">
                        <Label htmlFor="confirmPassword">
                          Confirm Password{" "}
                          <span className="text-destructive">*</span>
                        </Label>
                        <Input
                          id="confirmPassword"
                          type="password"
                          placeholder="Re-enter password"
                          required
                          value={formData.confirmPassword}
                          onChange={(e) =>
                            handleChange("confirmPassword", e.target.value)
                          }
                        />
                      </div>
                    </div>

                    {/* Password Requirements */}
                    <div className="rounded-lg border bg-muted/50 p-4">
                      <p className="text-sm font-medium text-foreground mb-2">
                        Password Requirements:
                      </p>
                      <ul className="space-y-1 text-sm text-muted-foreground">
                        <li className="flex items-center gap-2">
                          <CheckCircle2
                            className={`h-4 w-4 ${formData.password.length >= 8 ? "text-green-600" : "text-muted-foreground"}`}
                          />
                          At least 8 characters
                        </li>
                        <li className="flex items-center gap-2">
                          <CheckCircle2
                            className={`h-4 w-4 ${/[A-Z]/.test(formData.password) ? "text-green-600" : "text-muted-foreground"}`}
                          />
                          At least 1 uppercase letter
                        </li>
                        <li className="flex items-center gap-2">
                          <CheckCircle2
                            className={`h-4 w-4 ${/[0-9]/.test(formData.password) ? "text-green-600" : "text-muted-foreground"}`}
                          />
                          At least 1 number
                        </li>
                      </ul>
                    </div>
                  </div>
                </div>
              )}

              {error && (
                <Alert variant="destructive" className="mt-4">
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}

              {currentStep === 5 && (
                <label className="mt-5 flex items-start gap-3 text-sm">
                  <input
                    type="checkbox"
                    className="mt-1"
                    checked={formData.receivingAccountConsent}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        receivingAccountConsent: e.target.checked,
                      }))
                    }
                  />
                  I authorize CoovantaOS to use the registered cooperative and
                  contact details to set up its payment receiving account.
                </label>
              )}
              {currentStep === 5 && bot.field}
              {/* Navigation Buttons */}
              <div className="mt-6 flex flex-wrap justify-between gap-2">
                {currentStep > 1 ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handlePrevious}
                  >
                    <ChevronLeft className="mr-2 h-4 w-4" />
                    Previous
                  </Button>
                ) : (
                  <div />
                )}

                {/* Avoid turning the same DOM button into a submit during the Next click. */}
                {currentStep < 5 ? (
                  <Button
                    key="next"
                    type="button"
                    disabled={isLoading}
                    onClick={handleNext}
                  >
                    Next
                    <ChevronRight className="ml-2 h-4 w-4" />
                  </Button>
                ) : (
                  <Button
                    key="verify"
                    type="submit"
                    disabled={
                      isLoading ||
                      ((formData.selectedPlan === "trial" ||
                        codeSentTo !==
                          formData.adminEmail.trim().toLowerCase() ||
                        verifiedEmail ===
                          formData.adminEmail.trim().toLowerCase()) &&
                        !bot.ready)
                    }
                  >
                    {isLoading ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Please wait…
                      </>
                    ) : codeSentTo !==
                      formData.adminEmail.trim().toLowerCase() ? (
                      "Send verification code"
                    ) : verifiedEmail !==
                      formData.adminEmail.trim().toLowerCase() ? (
                      formData.selectedPlan === "trial" ? (
                        "Verify & start trial"
                      ) : (
                        "Verify email"
                      )
                    ) : formData.selectedPlan === "trial" ? (
                      "Start trial"
                    ) : (
                      "Proceed to payment"
                    )}
                  </Button>
                )}
              </div>
            </form>

            <div className="mt-6 text-center text-sm">
              Already have an account?{" "}
              <Link
                href="/auth/login"
                className="text-primary underline-offset-4 hover:underline"
              >
                Login here
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
      <SiteFooter />
    </div>
  );
}
