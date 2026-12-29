"use client";
import { useOffers, OfferPrice } from "@/components/marketing/offers";
import { smsPhone } from "@/lib/sms-policy";
import { PublicHelp } from "@/components/support/public-help";
import {
  societyType,
  societyTypes,
  societyError,
  nationalRegistry,
  CAC_LIMIT_MESSAGE,
  cacFilesError,
  type CacFiles,
} from "@/lib/cac-registration";
import { RegistrationLocation } from "@/components/auth/registration-location";
import { isNigeria } from "@/lib/nigeria-locations";
import { CacDocuments } from "@/components/auth/cac-documents";
import {ApplicationTracker,progress} from "@/components/auth/application-tracker";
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
import { Logo } from "@/components/landing/logo";
import { RegistrationProgress } from "@/components/auth/registration-progress";
import { SiteFooter } from "@/components/landing/site-footer";
import {
  AlertCircle,
  Globe2,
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

const headings = [
  "Choose your plan",
  "Cooperative profile",
  "Registration and contact details",
  "Documents and administrator",
];
const descriptions = [
  "Trials start on registration and last seven days. Live payments require a background check. Paid plans start after payment and approval.",
  "Use the name on your registration certificate. Your members will use the web address below to sign in.",
  "Copy the details from your registration certificate, then add your cooperative’s contact information.",
  "Set up the person responsible for this account. We’ll verify their email and Nigerian mobile number.",
];
export default function RegisterOrgPage() {
  const bot = useTurnstile("signup");
  const [resendAt, setResendAt] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(0);
  useEffect(() => {
    if (!resendAt) return;
    const tick = () => {
      const left = Math.max(0, Math.ceil((resendAt - Date.now()) / 1000));
      setSecondsLeft(left);
      if (!left) setResendAt(0);
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [resendAt]);
  const [codeSentTo, setCodeSentTo] = useState("");
  const [emailCode, setEmailCode] = useState("");
  const [smsSent, setSmsSent] = useState(false);
  const [phoneDone, setPhoneDone] = useState(false);
  const [pin, setPin] = useState("");
  const preview = process.env.NEXT_PUBLIC_VERCEL_ENV === "preview";
  function resetPhone() {
    setSmsSent(false);
    setPhoneDone(false);
    setPin("");
  }
  const [verifiedEmail, setVerifiedEmail] = useState("");
  const [documents, setDocuments] = useState<CacFiles>({});
  const [currentStep, setCurrentStep] = useState(1);
  const [previewPassed,setPreviewPassed]=useState(false);
  const [savingDraft,toggleDraft]=useState(false);
  const [draftMessage,setDraftMessage]=useState("");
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
    cvn: "",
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
  useEffect(()=>{
    if (preview || new URL(location.href).searchParams.get("resume")!=="1") return;
    let active=true;
    setIsLoading(true);
    progress("").then(result=>{
      if(!active)return;
      if(result.registered){location.assign("/auth/registration-status");return;}
      if(!result.snapshot||!Object.hasOwn(SUBSCRIPTION_PLANS,result.snapshot.selectedPlan))throw Error();
      setFormData(prev=>({...prev,...result.snapshot,adminEmail:result.email}));
      setDraftMessage("Draft restored. Review the saved details and re-enter private details and documents.");
      history.replaceState(history.state,"","/auth/register-org");
    }).catch(()=>{if(active)setDraftMessage("Use Track application to verify your email and reopen your draft.")})
      .finally(()=>{if(active)setIsLoading(false)});
    return ()=>{active=false};
  },[preview]);
  useEffect(()=>{
    if(smsSent&&!phoneDone)document.getElementById("sms-code")?.focus();
    else if(verifiedEmail) document.getElementById("phone-step")?.scrollIntoView({block:"center"});
  },[smsSent,phoneDone,verifiedEmail]);
  useEffect(() => {
    if (error)
      document
        .getElementById("signup-error")
        ?.scrollIntoView({ block: "nearest" });
  }, [error]);
  const handleChange = (field: string, value: string) => {
    if (field === "adminEmail" || field === "adminPhone") resetPhone();
    if (
      field === "adminEmail" &&
      value.trim().toLowerCase() !== formData.adminEmail.trim().toLowerCase()
    ) {
      setVerifiedEmail("");
      setCodeSentTo("");
      setEmailCode("");
      setResendAt(0);
      setSecondsLeft(0);
    }
    setFormData((prev) => ({
      ...prev,
      ...(field === "country" && isNigeria(value) !== isNigeria(prev.country)
        ? { state: "", lga: "" }
        : {}),
      ...(field === "state" && value !== prev.state ? { lga: "" } : {}),
      [field]: value,
    }));
  };

  const evidence = societyType(formData.registrationType);
  const number = formData.registrationNumber.trim();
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
      if (!formData.orgType) {
        document.getElementById("orgType")?.focus();
        setError("Choose your cooperative type.");
        return false;
      }
      if (!validCooperativeSubdomain(formData.portalSubdomain)) {
        document.getElementById("portalSubdomain")?.focus();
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
      if (!formData.registrationType) {
        document.getElementById("registrationType")?.focus();
        setError("Choose a registration type.");
        return false;
      }
      const issue = societyError(formData);
      if (issue) {
        setError(issue);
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
      if (!/^\+?[0-9 ()-]{10,30}$/.test(formData.officialPhone.trim())) {
        setError("Enter a valid official phone number.");
        document.getElementById("officialPhone")?.focus();
        return false;
      }
      if (!emailRegex.test(formData.officialEmail)) {
        setError("Please enter a valid email address");
        return false;
      }
    } else if (step === 4) {
      const issue = evidence
        ? cacFilesError(evidence, documents)
        : "Select the issuing authority first.";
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

      if (!smsPhone(formData.adminPhone)) {
        setError("Enter a Nigerian mobile number, for example 08012345678.");
        document.getElementById("adminPhone")?.focus();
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
          document.getElementById("portalSubdomain")?.focus();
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

  const returnToStep = (step: number) => {
    if (isLoading || step >= currentStep || step < 1) return;
    bot.reset();
    setError(null);
    setCurrentStep(step);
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
  async function checkPhone(send: boolean) {
    const response = await fetch("/api/cooperative/registration-email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: send ? "sms" : "confirm-sms",
        phone: formData.adminPhone,
        email: verifiedEmail,
        code: pin,
      }),
    });
    const result = await response.json();
    if (!response.ok) {
      if (result.code === "expired") {
        setVerifiedEmail("");
        setCodeSentTo("");
        resetPhone();
      }
      throw Error(result.error || "Please try again.");
    }
    setPin("");
    if (send) {
      setSmsSent(true);
      setResendAt(Date.now() + 60000);
      setSecondsLeft(60);
    } else {setPhoneDone(true);bot.reset();}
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
        const response = await fetch("/api/cooperative/registration-email", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "verify", email, code: emailCode }),
        });
        const value = await response.json();
        if (!response.ok)
          throw Error(value.error || "The code could not be verified.");
        if (!preview) {
          try {
            await progress(email,formData,5);
            setDraftMessage("Draft saved. Return through Track application within 14 days.");
          } catch(err) {
            setDraftMessage(err instanceof Error ? err.message : "Draft unavailable. You can still finish now.");
          }
        }
        setVerifiedEmail(email);
        setEmailCode("");
        return;
      }
      if (!preview && !phoneDone) {
        await checkPhone(!smsSent);
        return;
      }
      if (!bot.ready) throw Error("Complete the security check to continue.");
      if (
        formData.selectedPlan !== "trial" &&
        !offers?.base?.[formData.selectedPlan]
      ) {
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
        registrationNumber: number,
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
      if (evidence) {
        upload.set("payload", payload);
        for (const { kind } of evidence.documents) {
          const file = documents[kind];
          if (file) upload.set(kind, file, kind);
        }
      }
      const response = await fetch("/api/cooperative/register", {
        method: "POST",
        body: upload,
      }).finally(bot.reset);
      if (response.status === 413) {
        setCurrentStep(4);
        throw new Error(CAC_LIMIT_MESSAGE);
      }
      const data = await response.json();

      if (response.ok && data.preview === true) {
        setPreviewPassed(true);
        toast.success(
          "Preview validation passed. No files were stored, account created or payment started.",
        );
        return;
      }
      if (!response.ok) {
        if (response.status === 409) {
          apply(null);
          reloadOffers();
        }
        // Handle specific error codes with user-friendly messages
        let errorMessage = data.error || "Registration failed";

        if (/cooperative address.*reserved/i.test(errorMessage))
          setCurrentStep(2);
        if (data.code === "REGISTRATION_DOCUMENTS_INVALID") setCurrentStep(4);
        if (data.code === "PHONE_VERIFICATION_REQUIRED") resetPhone();
        if (data.code === "EMAIL_VERIFICATION_REQUIRED") {
          resetPhone();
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
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-[1216px] items-center justify-between px-4 sm:h-[74px] sm:px-8">
          <Link href="/" aria-label="CoovantaOS home">
            <Logo />
          </Link>
          <div className="flex items-center gap-3 text-sm">
            <span className="hidden text-slate-600 sm:block">
              Already registered?
            </span>
            <Link
              href="/find-cooperative"
              className="inline-flex items-center justify-center rounded-full border border-blue-200 px-4 py-2 font-medium text-[#074bb9] hover:bg-blue-50"
            >
              Sign in
              <ChevronRight className="ml-1 size-4" aria-hidden />
            </Link>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-[1216px] px-3 pb-12 pt-4 sm:px-8 sm:pt-8">
        {process.env.NEXT_PUBLIC_VERCEL_ENV === "preview" && (
          <p className="mb-4 rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-950">
            Registration preview · Use sample documents and a test inbox you
            control. Email codes are delivered. Validation stops before account
            creation, document storage or payment.
          </p>
        )}
        {!preview&&<div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-white px-5 py-4 text-sm">
          <a className="font-medium text-blue-700" href="/auth/track-application">Track application</a>
          {currentStep<5 && <button disabled={isLoading} type="button" className="font-medium text-blue-700" onClick={()=>toggleDraft(v=>!v)}>{savingDraft?"Back to registration":"Save for later"}</button>}
          {savingDraft&&currentStep<5&&<div className="w-full border-t pt-4">
            <ApplicationTracker draft={formData} stage={currentStep} initial={formData.adminEmail} onSent={()=>{setCodeSentTo("");setVerifiedEmail("");resetPhone()}}/>
          </div>}
          {draftMessage&&<p role="status" className="w-full text-slate-600">{draftMessage}</p>}
        </div>}
        <section hidden={savingDraft&&currentStep<5} style={savingDraft&&currentStep<5?{display:"none"}:undefined}
          id="registration-steps"
          tabIndex={-1}
          className="grid scroll-mt-4 rounded-2xl border border-[#d9e4f3] bg-white shadow-[0_12px_48px_-20px_#0b367832] outline-none lg:grid-cols-[276px_minmax(0,1fr)] lg:rounded-3xl xl:grid-cols-[300px_minmax(0,1fr)]"
        >
          <RegistrationProgress
            plan={formData.selectedPlan}
            price={validOffer?.amount}
            step={currentStep}
            disabled={isLoading}
            onReturn={returnToStep}
          />
          <div className="min-w-0 px-4 py-6 sm:p-8 xl:p-10">
            {currentStep < 5 && (
              <div className="mb-6">
                <p className="mb-2 hidden text-[11px] font-semibold uppercase tracking-[0.16em] text-[#0754ce] lg:block">
                  Step {currentStep} of 5
                </p>
                <h2 className="font-heading text-[21px] font-semibold leading-tight tracking-tight text-[#08275e] sm:text-[28px]">
                  {headings[currentStep - 1]}
                </h2>
                <p className="mt-2 max-w-2xl text-[13px] leading-6 text-slate-600 sm:text-sm">
                  {descriptions[currentStep - 1]}
                </p>
              </div>
            )}
            <form onSubmit={handleSubmit} className="registration-fields">
              {error && (
                <Alert
                  id="signup-error"
                  variant="destructive"
                  role="alert"
                  className="mb-5 border-red-200 bg-red-50"
                >
                  <AlertCircle className="size-4" />
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}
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
                        ? phoneDone
                          ? "Email and mobile verified"
                          : "Email verified"
                        : "Verify your email"}
                    </h2>
                    <p className="mt-2 text-sm text-muted-foreground">
                      {verifiedEmail ===
                      formData.adminEmail.trim().toLowerCase()
                        ? process.env.NEXT_PUBLIC_VERCEL_ENV === "preview"
                          ? "Review your sample application. Validation won’t start a trial or collect payment."
                          : !phoneDone
                            ? smsSent ? "Enter your SMS code and choose Verify mobile." : "Choose Send SMS code below to verify your mobile. Your registration is still in progress."
                            : formData.selectedPlan === "trial"
                              ? "Review your information before starting your trial."
                              : "Check your details before continuing to secure checkout."
                        : codeSentTo ===
                            formData.adminEmail.trim().toLowerCase()
                          ? `We sent a six-digit code to ${codeSentTo}.`
                          : bot.field
                            ? `Complete the security check, then request a verification code for ${formData.adminEmail}.`
                            : `Request a verification code for ${formData.adminEmail}.`}
                      {!preview && !verified && <span className="mt-1 block">Verifying saves your plan and basic cooperative details for 14 days. Private documents and passwords are excluded from drafts.</span>}
                    </p>
                  </div>
                  {verified && (
                    <section id="phone-step" className="mx-auto max-w-xl space-y-3 rounded-xl border border-blue-100 bg-blue-50/50 p-4 text-sm">
                      <h3 className="font-semibold text-[#08275e]">
                        {phoneDone ? "Mobile verified" : "Administrator mobile"}
                      </h3>
                      <p>
                        {formData.adminPhone} ·{" "}
                        {preview
                          ? "SMS is disabled in preview. No account can be created here."
                          : phoneDone
                            ? "Confirmed by SMS."
                            : smsSent
                              ? "Enter the code sent by SMS within five minutes."
                              : "We’ll send a six-digit code by SMS."}
                      </p>
                      {smsSent && !phoneDone && (
                        <>
                          <Label htmlFor="sms-code">SMS code</Label>
                          <Input
                            id="sms-code"
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            value={pin}
                            onChange={(e) =>
                              setPin(
                                e.target.value.replace(/\D/g, "").slice(0, 6),
                              )
                            }
                          />
                          <Button
                            type="button"
                            variant="outline"
                            disabled={isLoading || secondsLeft > 0}
                            onClick={async () => {
                              setIsLoading(true);
                              setError(null);
                              try {
                                await checkPhone(true);
                              } catch (e) {
                                setError(
                                  e instanceof Error
                                    ? e.message
                                    : "Try again later.",
                                );
                              } finally {
                                setIsLoading(false);
                              }
                            }}
                          >
                            {secondsLeft
                              ? "Resend in " + secondsLeft + "s"
                              : "Resend SMS"}
                          </Button>
                        </>
                      )}
                      <p className="text-xs leading-5 text-slate-600">
                        Our team checks the signed resolution and confirms your
                        authority with the cooperative before live payment
                        access.
                      </p>
                    </section>
                  )}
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
                            disabled={isLoading || secondsLeft > 0}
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
                            {secondsLeft
                              ? `Resend in ${secondsLeft}s`
                              : "Resend code"}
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
                </div>
              )}

              {/* Step 2: Cooperative Profile */}
              {currentStep === 2 && (
                <div className="space-y-4">
                  <div className="grid items-start gap-5 sm:grid-cols-2">
                    <div className="grid min-w-0 content-start gap-2">
                      <Label htmlFor="orgName">Cooperative name</Label>
                      <Input
                        id="orgName"
                        placeholder="e.g. Unity Cooperative Society"
                        autoComplete="organization"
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
                          placeholder="e.g. 2015"
                          min="1800"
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
                          placeholder="e.g. Agriculture"
                          value={formData.primarySector}
                          onChange={(e) =>
                            handleChange("primarySector", e.target.value)
                          }
                        />
                      </div>
                    </div>
                    <div className="grid min-w-0 content-start gap-2 rounded-xl border border-[#d4e5fc] bg-[#f3f8ff] p-3 sm:col-span-2 sm:p-4">
                      <Label htmlFor="portalSubdomain">
                        <Globe2 className="size-4 text-blue-700" aria-hidden />{" "}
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
                          placeholder="yourcoop"
                          aria-describedby="address-help"
                          disabled={isLoading}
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
                      <p
                        id="address-help"
                        className="text-xs leading-5 text-slate-600"
                      >
                        Use 3–40 letters, numbers or hyphens. Start with a
                        letter. We’ll check availability when you continue.
                      </p>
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
                            cvn: "",
                            issuingAuthority:
                              value === "coop_ncsr" ? nationalRegistry : "",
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
                          {Object.entries(societyTypes).map(([key, type]) => (
                            <SelectItem key={key} value={key}>
                              {type.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    {formData.registrationType === "coop_union" && (
                      <p className="text-sm text-slate-600">
                        Use the union’s own cooperative registration
                        certificate. An affiliation letter alone is
                        insufficient.
                      </p>
                    )}
                    <div className="grid items-start gap-5 sm:grid-cols-2">
                      <div className="grid min-w-0 content-start gap-2">
                        <Label htmlFor="cvn">
                          Cooperative Verification Number (optional)
                        </Label>
                        <Input
                          id="cvn"
                          maxLength={80}
                          placeholder="CVN, if issued by NCSR"
                          value={formData.cvn}
                          onChange={(e) => handleChange("cvn", e.target.value)}
                        />
                      </div>
                      <div className="grid min-w-0 content-start gap-2">
                        <Label htmlFor="registrationNumber">
                          Cooperative registration number
                        </Label>
                        <Input
                          id="registrationNumber"
                          required
                          maxLength={100}
                          placeholder="As shown on your certificate"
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
                          readOnly={formData.registrationType === "coop_ncsr"}
                          placeholder="Authority shown on the certificate"
                          value={formData.issuingAuthority}
                          onChange={(e) =>
                            handleChange("issuingAuthority", e.target.value)
                          }
                        />
                      </div>
                    </div>

                    <div className="grid items-start gap-5 sm:grid-cols-2">
                      <div className="grid min-w-0 content-start gap-2">
                        <Label htmlFor="dateOfRegistration">
                          Registration date
                        </Label>
                        <Input
                          id="dateOfRegistration"
                          max={new Date().toISOString().slice(0, 10)}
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
                          minLength={10}
                          maxLength={30}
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

                    <div className="grid items-start gap-5 sm:grid-cols-2">
                      <RegistrationLocation
                        id="state"
                        country={formData.country}
                        state={formData.state}
                        value={formData.state}
                        onChange={(value) => handleChange("state", value)}
                      />
                      <RegistrationLocation
                        id="lga"
                        country={formData.country}
                        state={formData.state}
                        value={formData.lga}
                        onChange={(value) => handleChange("lga", value)}
                      />
                    </div>
                    <div className="grid items-start gap-5 sm:grid-cols-2">
                      <div className="grid min-w-0 content-start gap-2">
                        <Label htmlFor="city">City or town</Label>
                        <Input
                          id="city"
                          required
                          placeholder="e.g. Kaduna"
                          value={formData.city}
                          onChange={(e) => handleChange("city", e.target.value)}
                        />
                      </div>
                      <div className="grid min-w-0 content-start gap-2">
                        <Label htmlFor="street">Street address</Label>
                        <Input
                          id="street"
                          required
                          placeholder="House number and street"
                          value={formData.street}
                          onChange={(e) =>
                            handleChange("street", e.target.value)
                          }
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Step 4: Primary Admin Details */}
              {currentStep === 4 && (
                <div className="space-y-4">
                  {evidence && number && (
                    <>
                      <CacDocuments
                        type={evidence}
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
                          placeholder="e.g. Amina Ibrahim"
                          autoComplete="name"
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
                          placeholder="e.g. amina@example.com"
                          autoComplete="email"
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
                    </div>

                    <RegistrationPasswords
                      password={formData.password}
                      confirmation={formData.confirmPassword}
                      onChange={handleChange}
                    />
                  </div>
                </div>
              )}

              {currentStep === 5 && verified && (preview || phoneDone) && (
                <section className="mx-auto mt-5 max-w-xl rounded-2xl border bg-slate-50 p-5 text-sm leading-6 text-slate-700">
                  <h3 className="font-semibold text-[#062363]">
                    Payment setup is optional
                  </h3>
                  <p className="mt-1">
                    Already have keys? After registration, sign in as the owner
                    and open <strong>Settings → Payment</strong> to connect
                    Paystack, Flutterwave, Monnify or Interswitch.
                  </p>
                  <p className="mt-2">
                    No keys yet? Finish registration now and follow the setup
                    guide later. Subscription fees are separate.
                  </p>
                  <label className="mt-4 flex border-t pt-3 items-start gap-3 text-sm leading-relaxed text-slate-700">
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
                    Optional · I authorise CoovantaOS to use the registered
                    cooperative and contact details to set up its Paystack
                    receiving account after approval.
                  </label>
                </section>
              )}
              {currentStep === 5 && (!verified||preview||phoneDone) && bot.field}
              {preview&&previewPassed&&<div role="status" className="mt-5 rounded-xl border border-blue-200 bg-blue-50 p-5 text-sm">
                <strong>Preview validation complete</strong>
                <p className="mt-2">Preview stops here. No account or trial has started. When registration is open, use the <a className="font-semibold underline" href="https://coovantaos.com.ng/auth/register-org">production registration page</a> to create the cooperative.</p>
              </div>}
              {/* Navigation Buttons */}
              <div className="mt-7 flex flex-wrap items-center justify-between gap-3 border-t pt-5 [&_button]:h-11 [&_button]:px-5 max-sm:[&:has(button[type=submit])]:flex-col-reverse max-sm:[&:has(button[type=submit])_button]:w-full">
                {currentStep > 1 ? (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={isLoading}
                    onClick={() => returnToStep(currentStep - 1)}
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
                    onClick={(e) => {
                      setError(null);
                      if (e.currentTarget.form?.reportValidity())
                        void handleNext();
                    }}
                  >
                    {isLoading && currentStep === 2
                      ? "Checking address…"
                      : "Continue"}
                    <ChevronRight className="ml-2 h-4 w-4" />
                  </Button>
                ) : (
                  <Button
                    key="verify"
                    type="submit"
                    disabled={
                      isLoading ||
                      (verified &&
                        !preview &&
                        !phoneDone &&
                        smsSent &&
                        pin.length !== 6) ||
                      (verified &&
                        (preview || phoneDone) &&
                        formData.selectedPlan !== "trial" &&
                        !!promo.trim() &&
                        !validOffer) ||
                      ((codeSentTo !==
                        formData.adminEmail.trim().toLowerCase() ||
                        (verified && (preview || phoneDone))) &&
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
                      "Verify email"
                    ) : !preview && !phoneDone ? (
                      smsSent ? (
                        "Verify mobile"
                      ) : (
                        "Send SMS code"
                      )
                    ) : process.env.NEXT_PUBLIC_VERCEL_ENV === "preview" ? (
                      "Validate preview"
                    ) : formData.selectedPlan === "trial" ? (
                      "Start trial"
                    ) : (
                      "Proceed to payment"
                    )}
                  </Button>
                )}
              </div>
            </form>
          </div>
        </section>
        <PublicHelp inline />
      </main>
      <SiteFooter />
    </div>
  );
}
