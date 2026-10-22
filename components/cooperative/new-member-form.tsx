"use client";

import { useRef, useState, type FormEvent } from "react";
import Link from "@/components/shared/navigation-link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  ArrowLeft,
  ArrowRight,
  UserRoundPlus,
  ShieldCheck,
  Mail,
  CheckCircle2,
  Eye,
  EyeOff,
  Copy,
  Loader2,
} from "lucide-react";
import { generateMemberPassword } from "@/lib/member-onboarding";
import { validPassword } from "@/lib/auth-input";
import { toast } from "sonner";

type Details = {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  address: string;
};
type Created = {
  memberId: string;
  email: string;
  password: string;
  verificationEmailSent: boolean;
  walletReady: boolean;
};
export function NewMemberForm({ organizationId }: { organizationId: string }) {
  const [details, setDetails] = useState<Details>({
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    address: "",
  });
  const [step, setStep] = useState<1 | 2>(1);
  const [custom, setCustom] = useState(false);
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState<Created | null>(null);
  const submitting = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  function goTo(next: 1 | 2) {
    setStep(next);
    setError("");
    requestAnimationFrame(() => heading.current?.focus());
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || created) return;
    setError("");
    if (custom && !validPassword(password)) {
      setError(
        "Use a strong password with at least 8 characters, including uppercase, lowercase, a number and a symbol.",
      );
      return;
    }
    if (step === 1) {
      if (!details.firstName.trim() || !details.lastName.trim()) {
        setError("Enter the member’s first and last name.");
        return;
      }
      goTo(2);
      return;
    }
    submitting.current = true;
    setBusy(true);
    try {
      const initialPassword = custom ? password : generateMemberPassword();
      const response = await fetch("/api/cooperative/members/create", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationId,
          ...details,
          email: details.email.trim().toLowerCase(),
          password: initialPassword,
        }),
      });
      const result = await response.json();
      if (!response.ok || !result.success)
        throw Error(
          result.error || "Member could not be created. Please retry.",
        );
      setCreated({
        memberId: result.memberId,
        email: details.email.trim().toLowerCase(),
        password: initialPassword,
        verificationEmailSent: result.verificationEmailSent === true,
        walletReady: result.walletReady !== false,
      });
      setPassword("");
      setShow(false);
      toast.success("Member created", {
        description:
          "Email verification and membership approval are still required.",
      });
      requestAnimationFrame(() => heading.current?.focus());
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Unable to create member. Please retry.",
      );
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }
  async function copyCredentials() {
    if (!created) return;
    try {
      await navigator.clipboard.writeText(
        `Member ID: ${created.memberId}\nEmail: ${created.email}\nInitial password: ${created.password}`,
      );
      toast.success("Access details copied", {
        description: "Share them privately with the member.",
      });
    } catch {
      toast.error(
        "Could not copy. Select and copy the access details manually.",
      );
    }
  }
  const field = (key: keyof Details) => ({
    value: details[key],
    onChange: (
      event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
    ) => setDetails((previous) => ({ ...previous, [key]: event.target.value })),
  });
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
      <section className="overflow-hidden rounded-2xl border bg-card shadow-sm">
        <div className="flex items-center gap-4 border-b p-6 sm:p-8">
          <span className="rounded-xl bg-indigo-500/10 p-3 text-indigo-600">
            <UserRoundPlus className="size-6" aria-hidden="true" />
          </span>
          <div>
            <h2
              ref={heading}
              tabIndex={-1}
              className="text-xl font-semibold tracking-tight outline-none"
            >
              {created
                ? "Member account created"
                : step === 1
                  ? "Member details"
                  : "Review membership"}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {created
                ? "Save the access details before leaving this page."
                : step === 1
                  ? "Enter their contact information and choose how to set up access."
                  : "Check the details before creating the account."}
            </p>
          </div>
        </div>
        {created ? (
          <div className="space-y-6 p-6 sm:p-8">
            <div
              role="status"
              className="flex gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900"
            >
              <CheckCircle2 className="size-5 shrink-0" />
              <p>
                The member has been added with <strong>pending</strong>{" "}
                membership. Approve their membership when your checks are
                complete.
              </p>
            </div>
            <dl className="grid gap-5 rounded-xl border bg-muted/30 p-5 sm:grid-cols-2">
              <div>
                <dt className="text-xs text-muted-foreground">Member ID</dt>
                <dd className="mt-1 font-mono font-semibold">
                  {created.memberId}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Email</dt>
                <dd className="mt-1 break-all text-sm">{created.email}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs text-muted-foreground">
                  Initial password
                </dt>
                <dd className="mt-2 flex items-center gap-3">
                  <Input
                    aria-label="Initial password"
                    readOnly
                    type={show ? "text" : "password"}
                    value={created.password}
                    className="font-mono"
                  />
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    aria-label={show ? "Hide password" : "Show password"}
                    onClick={() => setShow(!show)}
                  >
                    {show ? (
                      <EyeOff className="size-4" />
                    ) : (
                      <Eye className="size-4" />
                    )}
                  </Button>
                </dd>
              </div>
            </dl>
            <div
              role={created.verificationEmailSent ? "status" : "alert"}
              className={`rounded-xl border p-4 text-sm leading-6 ${created.verificationEmailSent ? "bg-muted/30" : "border-amber-200 bg-amber-50 text-amber-900"}`}
            >
              {created.verificationEmailSent
                ? "A verification email has been sent. The member must verify their email and have an approved membership before signing in."
                : "The account was created, but the verification email could not be sent. Do not create the member again. They can request a new verification link on the member sign-in page."}
            </div>
            {!created.walletReady && (
              <p
                role="alert"
                className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
              >
                The member was created, but their wallet needs attention.
                Contact support before funding it. Do not create another
                account.
              </p>
            )}
            <p className="text-xs leading-5 text-muted-foreground">
              Share the access details privately. The password will not be
              displayed again after you leave this page.
            </p>
            <div className="flex flex-wrap gap-3">
              <Button type="button" variant="outline" onClick={copyCredentials}>
                <Copy className="mr-2 size-4" />
                Copy access details
              </Button>
              <Button asChild className="bg-[#000080] hover:bg-indigo-900">
                <Link href="/auth/cooperative/members">
                  Go to members
                  <ArrowRight className="ml-2 size-4" />
                </Link>
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={submit} className="p-6 sm:p-8" aria-busy={busy}>
            <fieldset
              disabled={busy}
              className={step === 1 ? "space-y-6" : "hidden"}
            >
              <div className="grid gap-5 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="first-name">
                    First name <span className="text-muted-foreground">*</span>
                  </Label>
                  <Input
                    id="first-name"
                    autoComplete="given-name"
                    required
                    maxLength={80}
                    {...field("firstName")}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="last-name">
                    Last name <span className="text-muted-foreground">*</span>
                  </Label>
                  <Input
                    id="last-name"
                    autoComplete="family-name"
                    required
                    maxLength={80}
                    {...field("lastName")}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="member-email">
                    Email address{" "}
                    <span className="text-muted-foreground">*</span>
                  </Label>
                  <Input
                    id="member-email"
                    autoComplete="email"
                    type="email"
                    required
                    maxLength={254}
                    {...field("email")}
                  />
                  <p className="text-xs text-muted-foreground">
                    Their verification link will be sent here.
                  </p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="member-phone">
                    Phone number{" "}
                    <span className="text-muted-foreground">*</span>
                  </Label>
                  <Input
                    id="member-phone"
                    type="tel"
                    autoComplete="tel"
                    required
                    maxLength={30}
                    placeholder="+234…"
                    {...field("phone")}
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="member-address">
                  Residential address{" "}
                  <span className="font-normal text-muted-foreground">
                    (optional)
                  </span>
                </Label>
                <Textarea
                  id="member-address"
                  autoComplete="street-address"
                  maxLength={1000}
                  rows={3}
                  {...field("address")}
                />
              </div>
              <section className="space-y-4 rounded-xl border bg-muted/20 p-5">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <h3 className="text-sm font-semibold">Account access</h3>
                    <p className="mt-1 text-xs leading-5 text-muted-foreground">
                      Generate a secure initial password, or set one yourself.
                    </p>
                  </div>
                  <Switch
                    id="custom-password-toggle"
                    aria-label="Set a password manually"
                    checked={custom}
                    onCheckedChange={(value) => {
                      setCustom(value);
                      setPassword("");
                      setShow(false);
                    }}
                  />
                </div>
                <Label
                  htmlFor="custom-password-toggle"
                  className="block text-xs text-muted-foreground"
                >
                  Set a password manually
                </Label>
                {custom ? (
                  <div className="space-y-2">
                    <Label htmlFor="member-password">Initial password</Label>
                    <div className="relative">
                      <Input
                        id="member-password"
                        autoComplete="new-password"
                        type={show ? "text" : "password"}
                        required
                        minLength={8}
                        maxLength={72}
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                        className="pr-12"
                      />
                      <button
                        type="button"
                        className="absolute right-3 top-3 text-muted-foreground"
                        aria-label={show ? "Hide password" : "Show password"}
                        onClick={() => setShow(!show)}
                      >
                        {show ? (
                          <EyeOff className="size-4" />
                        ) : (
                          <Eye className="size-4" />
                        )}
                      </button>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      8–72 bytes, including uppercase, lowercase, a number and a
                      symbol.
                    </p>
                  </div>
                ) : (
                  <p className="flex gap-2 text-xs leading-5 text-muted-foreground">
                    <ShieldCheck className="size-4 shrink-0 text-indigo-600" />
                    Secure access details will appear after the member is
                    created.
                  </p>
                )}
              </section>
            </fieldset>
            {step === 2 && (
              <div className="space-y-6">
                <dl className="grid gap-5 rounded-xl bg-muted/30 p-5 sm:grid-cols-2">
                  {[
                    ["Full name", `${details.firstName} ${details.lastName}`],
                    ["Email", details.email],
                    ["Phone", details.phone],
                    ["Address", details.address || "Not provided"],
                    ["Password", custom ? "Set manually" : "Generate securely"],
                    ["Membership status", "Pending approval"],
                  ].map(([label, value]) => (
                    <div key={label}>
                      <dt className="text-xs text-muted-foreground">{label}</dt>
                      <dd className="mt-1 break-words text-sm font-medium">
                        {value}
                      </dd>
                    </div>
                  ))}
                </dl>
                <p className="flex gap-3 rounded-xl border p-4 text-sm leading-6 text-muted-foreground">
                  <Mail className="mt-1 size-5 shrink-0 text-indigo-600" />
                  Creating this account sends an email verification link.
                  Membership approval is a separate step; no funds are added.
                </p>
              </div>
            )}
            {error && (
              <p
                role="alert"
                className="mt-5 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800"
              >
                {error}
              </p>
            )}
            <footer className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t pt-6">
              {step === 2 ? (
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => goTo(1)}
                >
                  <ArrowLeft className="mr-2 size-4" />
                  Edit details
                </Button>
              ) : (
                <Button asChild variant="outline">
                  <Link href="/auth/cooperative/members">Cancel</Link>
                </Button>
              )}
              <Button
                type="submit"
                disabled={busy}
                className="bg-[#000080] hover:bg-indigo-900"
              >
                {busy ? (
                  <>
                    <Loader2 className="mr-2 size-4 motion-safe:animate-spin" />
                    Creating member…
                  </>
                ) : step === 1 ? (
                  <>
                    Review details
                    <ArrowRight className="ml-2 size-4" />
                  </>
                ) : (
                  <>
                    Create member
                    <UserRoundPlus className="ml-2 size-4" />
                  </>
                )}
              </Button>
            </footer>
          </form>
        )}
      </section>
      <aside className="space-y-5">
        <section className="rounded-2xl bg-[#10134b] p-6 text-white">
          <p className="text-xs font-semibold uppercase tracking-widest text-indigo-200">
            Membership onboarding
          </p>
          <h3 className="mt-3 text-lg font-semibold">
            A clear start for every member.
          </h3>
          <ol className="mt-6 space-y-5">
            {[
              "Add member details",
              "Verify their email",
              "Review and approve membership",
            ].map((label, index) => (
              <li key={label} className="flex gap-3 text-sm leading-6">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-white/10 text-xs">
                  {index + 1}
                </span>
                {label}
              </li>
            ))}
          </ol>
        </section>
        <section className="rounded-2xl border bg-card p-5">
          <ShieldCheck className="mb-3 size-5 text-indigo-600" />
          <h3 className="text-sm font-semibold">
            Handle access details with care
          </h3>
          <p className="mt-2 text-xs leading-6 text-muted-foreground">
            Use the member’s own email and phone number. Share their password
            privately and ask them to update it after signing in.
          </p>
        </section>
      </aside>
    </div>
  );
}
