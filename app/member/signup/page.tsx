"use client";
import { Suspense, useState, useEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";
import Link from "@/components/shared/navigation-link";
import { useCooperativePortal } from "@/components/auth/portal-host";
import { useTurnstile } from "@/components/auth/turnstile";
import { applicationForm } from "@/lib/membership-form";
import { validPassword } from "@/lib/auth-input";
import { Button } from "@/components/ui/button";
import { CheckCircle2, ShieldCheck } from "lucide-react";

const sections = [
  "Personal details",
  "Work and bank",
  "Next of kin",
  "Credentials",
  "Review",
];
const labels: Record<string, string> = {
  password: "Password",
  confirm: "Confirm password",
  bank_code: "Bank code",
  bank_name: "Bank name",
  bvn: "Bank verification number (BVN)",
  firstName: "First name",
  lastName: "Last name",
  email: "Email address",
  phone: "Phone number",
  date_of_birth: "Date of birth",
  address: "Residential address",
  occupation: "Occupation",
  employer: "Employer or business",
  monthly_income: "Monthly income (₦)",
  bank_account_name: "Account holder",
  bank_account_number: "Account number",
  next_of_kin_name: "Full name",
  next_of_kin_phone: "Contact number",
  next_of_kin_relationship: "Relationship",
};
const photos = [
  [
    "portrait",
    "Passport photograph",
    "A recent headshot for your profile icon.",
  ],
  [
    "selfie",
    "Current selfie",
    "Take a fresh photo of your face in good light.",
  ],
  [
    "document",
    "Government-issued photo ID",
    "Include the full document with your name and date of birth.",
  ],
];
const field =
  "mt-1.5 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-3 text-base font-normal text-slate-900 outline-blue-600";
const frame =
  "mx-auto max-w-3xl rounded-2xl border bg-white p-5 shadow-sm sm:p-8";
type Bank = { code: string; name: string };
function Verify({ busy }: { busy: boolean }) {
  const bot = useTurnstile("signup");
  return (
    <>
      {bot.field}
      <input type="hidden" name="turnstileToken" value={bot.token || ""} />
      <Button
        className="h-11 rounded-xl"
        disabled={busy || !bot.ready}
        type="submit"
      >
        {busy ? "Submitting…" : "Submit application"}
      </Button>
    </>
  );
}
function Application() {
  const q = useSearchParams(),
    portal = useCooperativePortal();
  const code = (
    q.get("reg_id") ||
    q.get("registration_id") ||
    q.get("coop") ||
    portal?.registrationId ||
    ""
  )
    .trim()
    .toUpperCase();
  const [org, setOrg] = useState<{
      id: string;
      name: string;
      collectBvn: boolean;
    }>(),
    [banks, setBanks] = useState<Bank[]>([]),
    [loading, load] = useState(true),
    [error, warn] = useState(""),
    [stage, go] = useState(0),
    [busy, wait] = useState(false),
    [created, done] = useState<any>(),
    [retry, inc] = useState(0);
  const [summary, setSummary] = useState<Record<string, string>>({}),
    [preview, setPreview] = useState("");
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (!preview) return;
    return () => URL.revokeObjectURL(preview);
  }, [preview]);
  useEffect(() => {
    const ctrl = new AbortController();
    async function start() {
      load(true);
      warn("");
      setOrg(undefined);
      try {
        if (!code)
          throw Error("Use the invitation link from your cooperative.");
        const r = await fetch(
          "/api/cooperative/verify?registration_id=" + encodeURIComponent(code),
          { signal: ctrl.signal, cache: "no-store" },
        );
        const data = await r.json();
        if (!r.ok || !data.organization)
          throw Error(data.error || "Check the invitation link.");
        if (ctrl.signal.aborted) return;
        setOrg(data.organization);
      } catch (e) {
        if (!ctrl.signal.aborted)
          warn(e instanceof Error ? e.message : "Please retry.");
      } finally {
        if (!ctrl.signal.aborted) load(false);
      }
    }
    void start();
    fetch("/api/banks/list", { signal: ctrl.signal })
      .then((r) => r.json())
      .then((d) => {
        if (!ctrl.signal.aborted && Array.isArray(d.banks))
          setBanks(d.banks.filter((b: Bank) => /^\d{2,9}$/.test(b.code)));
      })
      .catch(() => {});
    return () => ctrl.abort();
  }, [code, retry]);
  const [bank, choose] = useState("");
  const [captcha, reset] = useState(0);
  function change(n: number) {
    warn("");
    go(n);
    window.scrollTo({ top: 0, behavior: "instant" });
  }
  function input(
    name: string,
    type = "text",
    options: React.InputHTMLAttributes<HTMLInputElement> = {},
  ) {
    return (
      <label key={name} className="block min-w-0 text-sm font-medium">
        {labels[name] || name}
        <input
          name={name}
          required
          className={field}
          type={type}
          minLength={2}
          maxLength={120}
          {...options}
        />
      </label>
    );
  }
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || !org || !form.current) return;
    warn("");
    const f = new FormData(form.current),
      v = (k: string) => String(f.get(k) || "").trim();
    const group = form.current.querySelectorAll("fieldset")[stage];
    for (const el of Array.from(group.querySelectorAll("input,select"))) {
      if (!(el as HTMLInputElement).reportValidity()) return;
    }
    const selected = banks.find((b) => b.code === bank);
    if (selected) {
      f.set("bank_code", selected.code);
      f.set("bank_name", selected.name);
    }
    if (
      stage === 0 &&
      (!validPassword(f.get("password")) ||
        f.get("password") !== f.get("confirm"))
    )
      return warn(
        "Choose matching passwords with 8–72 characters, uppercase, lowercase, a number and a symbol.",
      );
    if (stage === 3 || stage === 4) {
      const data = applicationForm.safeParse(Object.fromEntries(f));
      if (!data.success) {
        const key = String(data.error.issues[0].path[0]);
        change(
          key.startsWith("next_")
            ? 2
            : key.startsWith("bank_") ||
                ["occupation", "employer", "monthly_income"].includes(key)
              ? 1
              : 0,
        );
        warn("Check " + (labels[key] || key.replaceAll("_", " ")) + ".");
        return;
      }
      const files = photos.map(([k]) => f.get(k) as File);
      if (
        files.some((file) => !file?.size || file.size > 2000000) ||
        files.reduce((a, b) => a + b.size, 0) > 4000000
      ) {
        change(3);
        return warn("Use images up to 2 MB each and 4 MB combined.");
      }
      setSummary({ ...data.data, bank_name: v("bank_name") });
    }
    if (stage < 4) {
      change(stage + 1);
      return;
    }
    f.set("organizationId", org.id);
    f.set("registrationId", code);
    f.delete("confirm");
    wait(true);
    try {
      const res = await fetch("/api/member/auth/register", {
        method: "POST",
        body: f,
      });
      const d = await res.json();
      if (!res.ok)
        throw Error(d.error || "Check the application and try again.");
      done(d);
      setPreview("");
      form.current?.reset();
    } catch (e) {
      warn(
        e instanceof Error ? e.message : "Check your email before retrying.",
      );
      reset((x) => x + 1);
    } finally {
      wait(false);
    }
  }
  const phone = {
    inputMode: "tel" as const,
    pattern: "(?:0|\\+?234)[789][01][0-9]{8}",
    placeholder: "08012345678",
  };
  if (loading)
    return (
      <div className={frame} role="status">
        Checking your invitation…
      </div>
    );
  if (!org)
    return (
      <div className={frame}>
        <h1 className="text-xl font-semibold">Membership application</h1>
        <p className="my-4" role="alert">
          {error}
        </p>
        <Button onClick={() => inc((x) => x + 1)}>Check again</Button>{" "}
        <Link href="/member/login">Member sign-in</Link>
      </div>
    );
  if (created)
    return (
      <section className={frame}>
        <CheckCircle2 className="mb-4 text-green-700" />
        <h1 className="text-2xl font-semibold">Application received</h1>
        <p className="my-4">
          Member ID · <strong>{created.memberId}</strong>
        </p>
        <p>
          {created.verificationEmailSent
            ? "Verify your email using the link we sent."
            : "Request a fresh verification link at member sign-in."}{" "}
          {org.name} will review your form and credentials before activating
          your account.
        </p>
        <Link className="mt-5 inline-block text-blue-700" href="/member/login">
          Continue to member sign-in →
        </Link>
      </section>
    );
  return (
    <form className={frame} ref={form} noValidate onSubmit={submit}>
      <p className="text-sm font-semibold text-blue-700">{org.name}</p>
      <h1 className="mt-2 text-2xl font-semibold text-[#062363]">
        Membership application
      </h1>
      <div className="my-5 flex gap-1.5">
        {sections.map((name, i) => (
          <span
            key={name}
            className={
              "h-1.5 flex-1 rounded-full " +
              (stage >= i ? "bg-blue-600" : "bg-slate-100")
            }
          />
        ))}
      </div>
      <h2 className="mb-5 text-lg font-semibold">
        <span className="pr-3 text-sm text-slate-500">{stage + 1} of 5</span>
        {sections[stage]}
      </h2>
      <fieldset hidden={stage !== 0}>
        <div className="grid gap-4 sm:grid-cols-2">
          {input("firstName", "text", { autoComplete: "given-name" })}
          {input("lastName", "text", { autoComplete: "family-name" })}
          {input("email", "email", { autoComplete: "email" })}
          {input("phone", "tel", phone)}
          {input("date_of_birth", "date", {
            min: "1900-01-01",
            max: new Date().toISOString().slice(0, 10),
          })}
          {input("address", "text", { minLength: 5, maxLength: 280 })}
          {input("password", "password", {
            autoComplete: "new-password",
            minLength: 8,
            maxLength: 72,
          })}
          {input("confirm", "password", {
            autoComplete: "new-password",
            maxLength: 72,
          })}
        </div>
        <p className="mt-3 text-sm text-slate-600">
          Use the names on your ID. Choose a password with 8–72 characters,
          uppercase, lowercase, a number and a symbol.
        </p>
      </fieldset>
      <fieldset hidden={stage !== 1}>
        <div className="grid gap-4 sm:grid-cols-2">
          {input("occupation")}
          {input("employer", "text", {
            placeholder: "Company, self-employed or not employed",
          })}
          {input("monthly_income", "number", {
            min: 0,
            step: "0.01",
            placeholder: "Enter 0 if none",
          })}
          <label className="text-sm font-medium">
            Bank
            <select
              className={field}
              required
              value={bank}
              onChange={(e) => choose(e.target.value)}
            >
              <option value="">Select your bank</option>
              {banks.map((b, i) => (
                <option key={b.code + i} value={b.code}>
                  {b.name}
                </option>
              ))}
              <option value="other">Enter bank manually</option>
            </select>
          </label>
          {bank === "other" && (
            <>
              {input("bank_name")}
              {input("bank_code", "text", {
                inputMode: "numeric",
                pattern: "[0-9]{2,9}",
              })}
            </>
          )}
          {input("bank_account_number", "text", {
            inputMode: "numeric",
            pattern: "[0-9]{10}",
            maxLength: 10,
          })}
          {input("bank_account_name")}
        </div>
        <p className="my-4 text-sm text-slate-600">
          Use your personal bank details. A wallet deposit number is issued
          separately after approval where available.
        </p>
        {org.collectBvn && (
          <div className="space-y-3 rounded-xl bg-blue-50 p-4 text-sm">
            {input("bvn", "password", {
              pattern: "[0-9]{11}",
              inputMode: "numeric",
              autoComplete: "off",
              maxLength: 11,
            })}
            <label className="flex items-start gap-2">
              <input
                className="mt-1"
                type="checkbox"
                required
                name="bvnConsent"
                value="yes"
              />
              I agree to encrypted storage of my 11-digit BVN for membership
              checks. Authorised owners of {org.name} may view the full number.
              Access is logged. It is retained with my approved membership and
              removed on rejection.
            </label>
          </div>
        )}
      </fieldset>
      <fieldset hidden={stage !== 2}>
        <div className="grid gap-4 sm:grid-cols-2">
          {input("next_of_kin_name")}
          {input("next_of_kin_phone", "tel", phone)}
          {input("next_of_kin_relationship")}
        </div>
      </fieldset>
      <fieldset hidden={stage !== 3}>
        <p className="mb-4 text-sm">
          Upload three different images in JPEG, PNG or WebP. Minimum 240 pixels
          per side, up to 2 MB each and 4 MB combined.
        </p>
        {photos.map(([key, title, hint]) => (
          <label key={key} className="mb-3 block rounded-xl border p-4 text-sm">
            <strong>{title}</strong>
            <p className="mt-1 text-slate-600">{hint}</p>
            <input
              name={key}
              required
              type="file"
              capture={key === "selfie" ? "user" : undefined}
              accept="image/jpeg,image/png,image/webp"
              className="mt-3 block w-full min-w-0"
              onChange={(e) => {
                if (key === "portrait")
                  setPreview(
                    e.target.files?.[0]
                      ? URL.createObjectURL(e.target.files[0])
                      : "",
                  );
              }}
            />
          </label>
        ))}
      </fieldset>
      <fieldset hidden={stage !== 4}>
        {stage === 4 && (
          <>
            <div className="flex items-center gap-3">
              {preview && (
                <img
                  src={preview}
                  alt="Profile photograph"
                  className="size-14 rounded-full object-cover"
                />
              )}
              <strong>
                {summary.firstName} {summary.lastName}
              </strong>
            </div>
            <dl className="my-4 grid gap-3 rounded-xl bg-slate-50 p-4 text-sm sm:grid-cols-2">
              {Object.entries(summary)
                .filter(([k]) => k !== "bank_code")
                .map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-slate-500">{labels[k] || "Bank"}</dt>
                    <dd className="break-words font-medium">{v}</dd>
                  </div>
                ))}
            </dl>
            <p className="mb-3 text-sm">
              Passport photograph, selfie and ID attached.{" "}
              {org.collectBvn ? "BVN supplied." : ""}
            </p>
            <label className="flex items-start gap-3 text-sm leading-6">
              <input
                type="checkbox"
                required
                name="consent"
                value="yes"
                className="mt-1.5"
              />
              I confirm these details are correct and consent to manual review
              by {org.name}. My profile photograph stays with my membership. My
              selfie and ID photos are removed after the decision. I understand
              submitted fields are locked.
            </label>
          </>
        )}
      </fieldset>
      {error && (
        <p
          role="alert"
          className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-800"
        >
          {error}
        </p>
      )}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t pt-5">
        {stage > 0 ? (
          <Button
            variant="outline"
            type="button"
            disabled={busy}
            onClick={() => change(stage - 1)}
          >
            Back
          </Button>
        ) : (
          <Link href="/member/login" className="text-sm text-blue-700">
            Member sign-in
          </Link>
        )}
        {stage === 4 ? (
          <Verify key={captcha} busy={busy} />
        ) : (
          <Button type="submit">
            {stage === 3 ? "Review application" : "Continue →"}
          </Button>
        )}
      </div>
      <p className="mt-5 flex gap-2 text-xs text-slate-500">
        <ShieldCheck size={16} />
        Your cooperative will review the application after you verify your
        email.
      </p>
    </form>
  );
}
export default function Signup() {
  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 sm:py-14">
      <Suspense fallback={<p>Opening application…</p>}>
        <Application />
      </Suspense>
    </main>
  );
}
