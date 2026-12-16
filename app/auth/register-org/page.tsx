"use client";
import { useOffers, OfferPrice } from "@/components/marketing/offers";
import { PublicHelp } from "@/components/support/public-help";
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
import { BusinessFields } from "@/components/auth/business-fields";
import {
  businessDescription,
  socialLinks,
  registrationProfile,
} from "@/lib/cooperative-profile";

import type React from "react";
import { Button } from "@/components/ui/button";
import { RegistrationPasswords } from "@/components/auth/registration-passwords";
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from "@/components/ui/input-otp";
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
import { useEffect, useRef, useState } from "react";
import { SiteHeader } from "@/components/landing/site-header";
import { SiteFooter } from "@/components/landing/site-footer";
import {
  AlertCircle,
  Check,
  Mail,
  Building2,
  UserRound,
  MapPin,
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

const steps = [
  "Plan",
  "Profile",
  "Registration",
  "Administrator",
  "Verification",
];
const headings = [
  "Choose a subscription plan",
  "Cooperative profile",
  "Legal and contact details",
  "Documents and administrator",
];
const descriptions = [
  "Start with a seven-day trial or select a paid plan. You can upgrade later.",
  "Use your registered name and choose a web address. After registration, contact support to correct these details.",
  "Use the information on your registration certificate and your official contact details.",
  "Enter the details of the person who will manage your cooperative’s account.",
];
export default function RegisterOrgPage() {
  const bot = useTurnstile("signup");
  const [resendAt, setResendAt] = useState(0);
  const [codeSentTo, setCodeSentTo] = useState("");
  const [emailCode, setEmailCode] = useState("");
  const [verifiedEmail, setVerifiedEmail] = useState("");
  const [documents, setDocuments] = useState<CacFiles>({});
  const [currentStep, setCurrentStep] = useState(1);
  const previousStep = useRef(1);
  useEffect(() => {
    if (previousStep.current === currentStep) return;
    previousStep.current = currentStep;
    const panel = document.getElementById("registration-steps");
    panel?.focus({ preventScroll: true });
    panel?.scrollIntoView({ block: "start", behavior: "instant" });
  }, [currentStep]);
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
    businessDescription: "",
    socialLinks: "",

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
      const description = businessDescription.safeParse(
        formData.businessDescription,
      );
      const links = socialLinks.safeParse(formData.socialLinks);
      if (!description.success || !links.success) {
        setError((description.error || links.error)!.issues[0].message);
        document
          .getElementById(
            description.success ? "socialLinks" : "businessDescription",
          )
          ?.focus();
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

      if (new TextEncoder().encode(formData.password).length > 72) {
        setError(
          "Please use a shorter password. The maximum length is 72 bytes.",
        );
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

  const [promo, setPromo] = useState(""),
    [applied, apply] = useState<{
      plan: string;
      amount: number;
      code: string;
    } | null>(null);
  const { data: offers, mutate: reloadOffers } = useOffers(false);
  const validOffer =
    applied?.plan === formData.selectedPlan && applied?.code === promo.trim()
      ? applied
      : null;
  async function checkOffer() {
    setIsLoading(true);
    setError(null);
    apply(null);
    try {
      const r = await fetch("/api/offers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          target: formData.selectedPlan,
          code: promo.trim(),
        }),
      });
      const d = await r.json();
      if (!r.ok) throw Error(d.error);
      apply({
        plan: formData.selectedPlan,
        amount: d.amount,
        code: promo.trim(),
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to apply the code.");
    } finally {
      setIsLoading(false);
    }
  }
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
      if(formData.selectedPlan!=="trial" && !offers?.base?.[formData.selectedPlan]){
        await reloadOffers();
        throw Error("Review the latest package price before continuing.");
      }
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
        ...(formData.selectedPlan !== "trial"
          ? {
              promoCode: validOffer?.code || "",
              expectedPrice:
                validOffer?.amount ??
                offers?.prices?.[formData.selectedPlan] ??
                offers?.base?.[formData.selectedPlan],
            }
          : {}),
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
        if (response.status === 409) {
          apply(null);
          reloadOffers();
        }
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

  const verified = verifiedEmail === formData.adminEmail.trim().toLowerCase();
  return (
    <div data-registration="" className="min-h-screen w-full bg-[#f3f7fc]">
      <SiteHeader />
      <main className="mx-auto w-full max-w-[960px] px-3 pb-20 pt-6 sm:px-6 sm:pt-10">
        <div className="mb-6 text-center">
          <h1 className="font-heading text-2xl font-semibold tracking-tight text-[#092353] sm:text-3xl">
            Register your cooperative
          </h1>
        </div>
        <section className="rounded-2xl border border-[#dfe7f3] bg-white shadow-[0_10px_36px_-16px_#113d7826]">
          <div
            id="registration-steps"
            tabIndex={-1}
            className="scroll-mt-3 rounded-t-2xl sm:scroll-mt-20 border-b border-slate-200 bg-[#fafcff] px-3 py-5 outline-none sm:px-8"
          >
            <ol aria-label="Registration progress" className="grid grid-cols-5">
              {steps.map((name, i) => {
                const step = i + 1,
                  done = currentStep > step,
                  active = currentStep === step;
                return (
                  <li
                    key={name}
                    aria-current={active ? "step" : undefined}
                    className="relative flex min-w-0 flex-col items-center gap-2"
                  >
                    {step < steps.length && (
                      <span
                        aria-hidden
                        className={
                          "absolute left-1/2 top-4 h-0.5 w-full " +
                          (done ? "bg-primary" : "bg-slate-200")
                        }
                      />
                    )}
                    <span
                      className={
                        "relative grid size-8 place-items-center rounded-full border text-sm font-semibold " +
                        (active
                          ? "border-primary bg-primary text-white ring-4 ring-blue-100"
                          : done
                            ? "border-primary bg-primary text-white"
                            : "border-slate-200 bg-white text-slate-500")
                      }
                    >
                      {done ? <Check aria-hidden className="size-4" /> : step}
                    </span>
                    <span
                      className={
                        "max-sm:sr-only text-xs font-medium sm:text-sm " +
                        (active
                          ? "text-primary"
                          : done
                            ? "text-foreground"
                            : "text-slate-500")
                      }
                    >
                      {name}
                    </span>
                  </li>
                );
              })}
            </ol>
          </div>
          <div className="px-4 py-6 sm:px-8 sm:py-8">
            {currentStep < 5 && (
              <div className="mb-6">
                <p className="mb-1.5 text-xs font-semibold uppercase tracking-widest text-primary">
                  Step {currentStep} of 5
                </p>
                <h2 className="font-heading text-xl font-semibold tracking-tight sm:text-2xl">
                  {currentStep === 4 && !cac
                    ? "Primary administrator"
                    : headings[currentStep - 1]}
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                  {descriptions[currentStep - 1]}
                </p>
              </div>
            )}
            <form onSubmit={handleSubmit} className="registration-fields">
              {currentStep === 5 && (
                <div className="space-y-5 [overflow-wrap:anywhere]">
                  <div
                    className={
                      "mx-auto grid size-14 place-items-center rounded-2xl " +
                      (verified
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-blue-50 text-primary")
                    }
                  >
                    {verified ? (
                      <CheckCircle2 className="size-7" />
                    ) : (
                      <Mail className="size-7" />
                    )}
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
                        ? formData.selectedPlan === "trial"
                          ? "Your trial is ready to start."
                          : "Check your details before continuing to secure checkout."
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
                          <Label
                            className="justify-center"
                            htmlFor="registration-code"
                          >
                            Verification code
                          </Label>
                          <InputOTP
                            id="registration-code"
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            maxLength={6}
                            pattern="[0-9]*"
                            value={emailCode}
                            onChange={setEmailCode}
                            containerClassName="justify-center"
                          >
                            <InputOTPGroup className="gap-1 sm:gap-2">
                              {Array.from({ length: 6 }, (_, index) => (
                                <InputOTPSlot
                                  key={index}
                                  index={index}
                                  className="h-12 w-8 rounded-lg border bg-white text-xl font-semibold sm:w-11"
                                />
                              ))}
                            </InputOTPGroup>
                          </InputOTP>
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
                    <div className="mx-auto max-w-xl rounded-xl border border-blue-100 bg-blue-50/50 p-5 text-sm">
                      <p className="font-semibold">{formData.orgName}</p>
                      <p className="mt-1 text-slate-600">
                        {formData.adminEmail}
                      </p>
                      <p className="mt-1 text-primary">
                        {formData.portalSubdomain}.coovantaos.com.ng
                      </p>
                      <div className="mt-4 flex flex-wrap justify-between gap-2 border-t border-blue-100 pt-4 font-semibold">
                        <span>{selectedPlanDetails.name}</span>
                        <span>
                          {formData.selectedPlan === "trial" ? (
                            "Free"
                          ) : (
                            <OfferPrice
                              plan={formData.selectedPlan}
                              override={validOffer?.amount}
                            />
                          )}
                        </span>
                      </div>
                      {formData.selectedPlan !== "trial" && (
                        <>
                          <div className="mt-4 flex flex-wrap items-end gap-2">
                            <label className="flex-1 text-sm">
                              Promotion code (optional)
                              <Input
                                className="mt-1 bg-white"
                                value={promo}
                                maxLength={24}
                                onChange={(e) => {
                                  apply(null);
                                  setPromo(e.target.value.toUpperCase());
                                }}
                              />
                            </label>
                            <Button
                              type="button"
                              disabled={!promo.trim() || isLoading}
                              variant="outline"
                              onClick={
                                validOffer
                                  ? () => {
                                      apply(null);
                                      setPromo("");
                                    }
                                  : checkOffer
                              }
                            >
                              {validOffer ? "Remove" : "Apply"}
                            </Button>
                          </div>
                          {validOffer && (
                            <p className="mt-2 text-emerald-700" role="status">
                              Promotion applied
                            </p>
                          )}
                          <p className="mt-3 leading-relaxed text-slate-600">
                            We’ll submit your application for review once
                            Paystack confirms your payment. Your subscription
                            starts upon approval.
                          </p>
                        </>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Step 1: Subscription Plan Selection */}
              {currentStep === 1 && (
                <div className="space-y-6">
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
                  <div className="grid items-start gap-5 sm:grid-cols-2">
                    <div className="grid min-w-0 content-start gap-2 sm:col-span-2">
                      <Label htmlFor="portalSubdomain">
                        Cooperative web address
                      </Label>
                      <div className="flex min-w-0 items-center overflow-hidden rounded-lg border border-slate-300 bg-white focus-within:ring-2 focus-within:ring-ring">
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
                        <span className="shrink-0 border-l bg-slate-50 px-2 py-3 text-[11px] text-muted-foreground sm:text-sm">
                          .coovantaos.com.ng
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Use 3–40 letters, numbers or hyphens. Start with a
                        letter.
                      </p>
                    </div>
                    <div className="grid min-w-0 content-start gap-2">
                      <Label htmlFor="orgName">Cooperative name</Label>
                      <Input
                        id="orgName"
                        placeholder="e.g. Unity Cooperative Society"
                        required
                        value={formData.orgName}
                        onChange={(e) =>
                          handleChange("orgName", e.target.value)
                        }
                      />
                    </div>

                    <div className="grid min-w-0 content-start gap-2">
                      <Label htmlFor="orgType">Cooperative type</Label>
                      <Select
                        value={formData.orgType}
                        onValueChange={(value) =>
                          handleChange("orgType", value)
                        }
                      >
                        <SelectTrigger
                          id="orgType"
                          className="w-full whitespace-normal text-left"
                        >
                          <SelectValue placeholder="Choose a type" />
                        </SelectTrigger>
                        <SelectContent
                          className="w-[var(--radix-select-trigger-width)] rounded-xl"
                          collisionPadding={12}
                        >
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

                    <div className="contents">
                      <div className="grid min-w-0 content-start gap-2">
                        <Label htmlFor="yearEstablished">
                          Year established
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
                      <div className="grid min-w-0 content-start gap-2">
                        <Label htmlFor="primarySector">Primary sector</Label>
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
                    <BusinessFields
                      description={formData.businessDescription}
                      links={formData.socialLinks}
                      onDescription={(v) =>
                        handleChange("businessDescription", v)
                      }
                      onLinks={(v) => handleChange("socialLinks", v)}
                    />
                  </div>
                </div>
              )}

              {/* Step 3: Legal & Contact Information */}
              {currentStep === 3 && (
                <div className="space-y-4">
                  <h3 className="flex items-center gap-2 font-semibold">
                    <Building2 className="size-4 text-primary" />
                    Registration details
                  </h3>
                  <div className="grid gap-5">
                    <div className="grid min-w-0 content-start gap-2">
                      <Label htmlFor="registrationType">
                        Registration type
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
                        <SelectContent
                          className="w-[var(--radix-select-trigger-width)] rounded-xl"
                          collisionPadding={12}
                        >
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

                    <div className="grid items-start gap-5 sm:grid-cols-2">
                      <div className="grid min-w-0 content-start gap-2">
                        <Label htmlFor="registrationNumber">
                          {cac ? `${cac.prefix} Number` : "Registration number"}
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
                      <div className="grid min-w-0 content-start gap-2">
                        <Label htmlFor="issuingAuthority">
                          Issuing authority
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
                          {number ? `${number} · Valid format` : numberHelp}
                        </p>
                        <p className="text-muted-foreground">
                          In Step 4, attach{" "}
                          {cac.prefix === "BN"
                            ? "your CAC certificate only."
                            : "your Certificate of Incorporation, CAC Status Report and MEMART."}
                        </p>
                      </div>
                    )}

                    <div className="grid items-start gap-5 sm:grid-cols-2">
                      <div className="grid min-w-0 content-start gap-2">
                        <Label htmlFor="dateOfRegistration">
                          Registration date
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
                      <div className="grid min-w-0 content-start gap-2">
                        <Label htmlFor="country">Country</Label>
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
                    <h3 className="mt-1 flex items-center gap-2 border-t pt-5 font-semibold">
                      <MapPin className="size-4 text-primary" />
                      Contact and address
                    </h3>
                    <div className="grid items-start gap-5 sm:grid-cols-2">
                      <div className="grid min-w-0 content-start gap-2">
                        <Label htmlFor="officialEmail">Official email</Label>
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
                      <div className="grid min-w-0 content-start gap-2">
                        <Label htmlFor="officialPhone">Official phone</Label>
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

                    <div className="grid min-w-0 content-start gap-2">
                      <Label htmlFor="street">Street address</Label>
                      <Input
                        id="street"
                        required
                        placeholder="e.g., 123 Main Street"
                        value={formData.street}
                        onChange={(e) => handleChange("street", e.target.value)}
                      />
                    </div>

                    <div className="grid items-start gap-5 sm:grid-cols-2">
                      <div className="grid min-w-0 content-start gap-2">
                        <Label htmlFor="city">City</Label>
                        <Input
                          id="city"
                          required
                          placeholder="e.g., Lagos"
                          value={formData.city}
                          onChange={(e) => handleChange("city", e.target.value)}
                        />
                      </div>
                      <div className="grid min-w-0 content-start gap-2">
                        <Label htmlFor="lga">LGA</Label>
                        <Input
                          id="lga"
                          required
                          placeholder="e.g., Ikeja"
                          value={formData.lga}
                          onChange={(e) => handleChange("lga", e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="grid min-w-0 content-start gap-2">
                      <Label htmlFor="state">State</Label>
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
                      <h3 className="flex items-center gap-2 pt-3 font-semibold">
                        <UserRound className="size-4 text-primary" />
                        Primary administrator
                      </h3>
                    </>
                  )}
                  <div className="grid gap-5">
                    <div className="grid items-start gap-5 sm:grid-cols-2">
                      <div className="grid min-w-0 content-start gap-2">
                        <Label htmlFor="adminName">Full name</Label>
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
                      <div className="grid min-w-0 content-start gap-2">
                        <Label htmlFor="adminRole">Role or position</Label>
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

                    <div className="grid items-start gap-5 sm:grid-cols-2">
                      <div className="grid min-w-0 content-start gap-2">
                        <Label htmlFor="adminEmail">Email address</Label>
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
                      <div className="grid min-w-0 content-start gap-2">
                        <Label htmlFor="adminPhone">Phone number</Label>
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

                    <div className="grid min-w-0 content-start gap-2">
                      <Label htmlFor="adminDateOfBirth">Date of birth</Label>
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
                        The primary administrator must be at least 18 years old.
                      </p>
                    </div>

                    <RegistrationPasswords
                      password={formData.password}
                      confirmation={formData.confirmPassword}
                      onChange={handleChange}
                    />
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
                <label className="mx-auto mt-5 flex max-w-xl items-start gap-3 text-sm leading-relaxed text-slate-700">
                  <input
                    type="checkbox"
                    className="mt-1 size-4 shrink-0 accent-primary"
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
              <div className="mt-7 flex flex-wrap items-center justify-between gap-3 border-t pt-5 [&_button]:h-11 [&_button]:px-5 max-sm:[&:has(button[type=submit])]:flex-col-reverse max-sm:[&:has(button[type=submit])_button]:w-full">
                {currentStep > 1 ? (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={isLoading}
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
                    {isLoading && currentStep === 2 ? "Checking…" : "Next"}
                    <ChevronRight className="ml-2 h-4 w-4" />
                  </Button>
                ) : (
                  <Button
                    key="verify"
                    type="submit"
                    disabled={
                      isLoading ||
                      (verified &&
                        formData.selectedPlan !== "trial" &&
                        !!promo.trim() &&
                        !validOffer) ||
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
                Sign in
              </Link>
            </div>
          </div>
        </section>
        <PublicHelp inline />
      </main>
      <SiteFooter />
    </div>
  );
}
