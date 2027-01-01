"use client";
import { Suspense, useState, useEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";
import Link from "@/components/shared/navigation-link";
import { useCooperativePortal } from "@/components/auth/portal-host";
import { ContactCheck } from "@/components/member/contact-check";
import { applicationForm } from "@/lib/membership-form";
import { validPassword } from "@/lib/auth-input";
import { Button } from "@/components/ui/button";
import { CheckCircle2, ShieldCheck } from "lucide-react";

const sections = [
  "Personal details",
  "Work and bank",
  "Next of kin",
  "Credentials",
  "Review and verify",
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
    "Passport photograph or selfie",
    "Use a clear, recent photo of your face. This will also be your profile picture.",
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
const hints: Record<string, string> = {
  firstName: "As shown on your ID",
  lastName: "Surname on your ID",
  email: "name@example.com",
  phone: "08012345678",
  date_of_birth: "Use the date on your photo ID",
  address: "House number, street, area and city",
  password: "Create a secure password",
  confirm: "Repeat your password",
  employer: "Business name, self-employed or not applicable",
  monthly_income: "Exact amount before deductions, e.g. 150000",
  bank_name: "Name of financial institution",
  bank_code: "Bank code, e.g. 044",
  bank_account_name: "Full name as shown by your bank",
  bank_account_number: "10-digit personal bank account",
  next_of_kin_name: "First name and surname",
  next_of_kin_phone: "08012345678",
  bvn: "11 digits, without spaces",
};
const occupations = {
  Employment: [
    "Civil servant",
    "Private sector employee",
    "Teacher or lecturer",
    "Health professional",
    "Uniformed services",
  ],
  "Business and trade": [
    "Self-employed",
    "Business owner",
    "Trader",
    "Artisan",
    "Farmer",
    "Freelancer or consultant",
  ],
  "Other circumstances": [
    "Student",
    "Retired",
    "Homemaker",
    "Not employed",
    "Other",
  ],
};
const relationships = [
  "Spouse",
  "Parent",
  "Brother",
  "Sister",
  "Child",
  "Guardian",
  "Other relative",
  "Other",
];
const secondary =
  "inline-flex min-h-10 items-center justify-center rounded-xl border border-slate-300 bg-white px-4 text-sm font-medium text-blue-800 hover:bg-slate-50";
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
  const [captcha, reset] = useState(0),
    [proof, verify] = useState(""),
    [occupation, selectOccupation] = useState(""),
    [relationship, selectRelationship] = useState("");
  function change(n: number) {
    warn("");
    verify("");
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
          placeholder={hints[name]}
          name={name}
          required
          className={field}
          type={type}
          minLength={2}
          maxLength={120}
          {...options}
        />
        {name === "date_of_birth" && (
          <span className="text-xs font-normal text-slate-500">
            {hints[name]}
          </span>
        )}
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
    if (!proof) return warn("Verify your email and phone before submitting.");
    f.set("contactProof", proof);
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
      if (res.status === 410) {
        verify("");
        reset((x) => x + 1);
      }
      if (!res.ok)
        throw Error(d.error || "Check the application and try again.");
      done(d);
      setPreview("");
      form.current?.reset();
    } catch (e) {
      warn(
        e instanceof Error
          ? e.message
          : "Check your connection before retrying.",
      );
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
        <Link className={secondary} href="/member/login">
          Member sign-in
        </Link>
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
          Email and phone verified. Keep your member ID for sign-in. {org.name}{" "}
          will review your form and credentials before activating your account.
        </p>
        <Link className={secondary + " mt-5"} href="/member/login">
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
          <label className="text-sm font-medium">
            Occupation
            <select
              className={field}
              name={occupation === "Other" ? undefined : "occupation"}
              value={occupation}
              onChange={(e) => selectOccupation(e.target.value)}
              required
            >
              <option value="">Choose your occupation</option>
              {Object.entries(occupations).map(([group, items]) => (
                <optgroup key={group} label={group}>
                  {items.map((item) => (
                    <option key={item}>{item}</option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
          {occupation === "Other" &&
            input("occupation", "text", {
              placeholder: "Describe your occupation",
            })}
          {input("employer", "text", {
            placeholder: "Company, self-employed or not employed",
          })}
          {input("monthly_income", "number", {
            min: 0,
            step: "0.01",
            list: "monthly-income",
            placeholder: "Enter your income or 0 if none",
          })}
          <datalist id="monthly-income">
            {[0, 50000, 100000, 150000, 200000, 300000, 500000, 1000000].map(
              (n) => (
                <option key={n} value={n}>
                  ₦{n.toLocaleString("en-NG")}
                </option>
              ),
            )}
          </datalist>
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
          Use your personal bank details here. After approval, open Wallet to
          generate a separate virtual account if your cooperative offers one.
        </p>
        {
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
        }
      </fieldset>
      <fieldset hidden={stage !== 2}>
        <div className="grid gap-4 sm:grid-cols-2">
          {input("next_of_kin_name")}
          {input("next_of_kin_phone", "tel", phone)}
          <label className="text-sm font-medium">
            Relationship
            <select
              required
              className={field}
              name={
                relationship === "Other"
                  ? undefined
                  : "next_of_kin_relationship"
              }
              value={relationship}
              onChange={(e) => selectRelationship(e.target.value)}
            >
              <option value="">Select your relationship</option>
              {relationships.map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
          {relationship === "Other" &&
            input("next_of_kin_relationship", "text", {
              placeholder: "How are you related?",
            })}
        </div>
      </fieldset>
      <fieldset hidden={stage !== 3}>
        <p className="mb-4 text-sm">
          Upload two different images in JPEG, PNG or WebP. Minimum 240 pixels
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
              accept="image/jpeg,image/png,image/webp"
              className="mt-3 block w-full min-w-0 text-xs file:mr-3 file:cursor-pointer file:rounded-lg file:border-0 file:bg-blue-50 file:px-4 file:py-3 file:font-semibold file:text-blue-800"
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
                    <dd className="break-words font-medium">
                      {k === "monthly_income"
                        ? new Intl.NumberFormat("en-NG", {
                            style: "currency",
                            currency: "NGN",
                          }).format(Number(v))
                        : v}
                    </dd>
                  </div>
                ))}
            </dl>
            <p className="mb-3 text-sm">
              Profile photograph and ID attached. BVN supplied.
            </p>
            <ContactCheck
              key={captcha}
              org={org.id}
              email={summary.email}
              phone={summary.phone}
              registration={code}
              onVerified={verify}
            />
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
              ID photo is removed after the decision. I understand submitted
              fields are locked.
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
          <Link href="/member/login" className={secondary}>
            Member sign-in
          </Link>
        )}
        {stage === 4 ? (
          <Button type="submit" disabled={busy || !proof}>
            {busy ? "Submitting…" : "Submit application"}
          </Button>
        ) : (
          <Button type="submit">
            {stage === 3 ? "Review application" : "Continue →"}
          </Button>
        )}
      </div>
      <p className="mt-5 flex gap-2 text-xs text-slate-500">
        <ShieldCheck size={16} />
        Verify your email and phone in the final step. Your cooperative will
        review your completed application.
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
