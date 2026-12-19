"use client";
import { type Duty, dutyLabel, DUTIES } from "@/lib/staff-permissions";
import { SectionLoading } from "@/components/shared/page-loading";
import {
  LoanAssessments,
  LoanAssessmentHistory,
} from "@/components/staff/loan-assessments";
import { ClientDevice } from "@/components/console/client-device";
import { SignInLocation } from "@/components/console/sign-in-location";
import { isSignInEvent } from "@/lib/sign-in-location";
import { useEffect, useRef, useState } from "react";
import useSWR from "swr";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  RefreshCw,
  ArrowRight,
  Users,
  Landmark,
  ReceiptText,
  ShieldCheck,
  ChartNoAxesCombined,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { memberMoney } from "@/lib/member-dashboard";
import { staffCan, STAFF_ROLES, isStaffRole } from "@/lib/staff-permissions";
import type { StaffSection } from "@/lib/staff-workspace";
import { toast } from "sonner";
const views = {
  overview: {
    title: "Your working day",
    subtitle: "A clear view of your responsibilities and cooperative activity.",
  },
  members: {
    title: "Member directory",
    subtitle: "Cooperative member records available to your role.",
  },
  loans: {
    title: "Loan workspace",
    subtitle: "Review applications, record decisions and track the next stage.",
  },
  transactions: {
    title: "Financial records",
    subtitle:
      "Recorded ledger entries. Pending payments are not available funds. Linked transfers may have separate entries.",
  },
  audit: {
    title: "Activity & security",
    subtitle: "Who acted, when they acted and the recorded outcome.",
  },
  reports: {
    title: "Operational reports",
    subtitle:
      "Current record counts from your cooperative, scoped to your role.",
  },
};
async function fetcher(url: string) {
  const response = await fetch(url, {
    credentials: "include",
    cache: "no-store",
  });
  const data = await response.json();
  if (!response.ok)
    throw Object.assign(Error(data.error || "Workspace unavailable"), {
      status: response.status,
    });
  return data;
}
function time(value: string) {
  return value
    ? new Intl.DateTimeFormat("en-NG", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Africa/Lagos",
      }).format(new Date(value))
    : "—";
}
function status(value: string) {
  return (
    <span className="inline-block rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium capitalize text-slate-600">
      {value?.replaceAll("_", " ") || "—"}
    </span>
  );
}
export function StaffWorkspace({
  section,
  role,
  duties,
  name,
  organizationName,
  endpoint = "/api/staff/workspace",
  ownerView = false,
}: {
  section: StaffSection;
  role: string;
  duties?: Duty[];
  name: string;
  organizationName: string;
  endpoint?: string;
  ownerView?: boolean;
}) {
  const router = useRouter();
  const [page, setPage] = useState(1),
    [search, setSearch] = useState(""),
    [loan, setLoan] = useState<any>(null),
    [recommendation, setRecommendation] = useState("more_information"),
    [notes, setNotes] = useState(""),
    [pending, setPending] = useState(false),
    [error, setError] = useState("");
  const [loanStatus, setLoanStatus] = useState("pending");
  const [confirmed, setConfirmed] = useState(false);
  const canDecide = staffCan({ role: role, duties }, "decide_loans");
  const {
    data: review,
    error: reviewError,
    mutate: reloadReview,
  } = useSWR(
    loan ? `/api/staff/loan-decisions?loanId=${loan.id}` : null,
    fetcher,
    { shouldRetryOnError: false },
  );
  useEffect(() => {
    setConfirmed(false);
  }, [loan?.id, review?.loan?.updated_at]);
  const busy = useRef(false);
  const {
    data,
    error: loadError,
    isLoading,
    isValidating,
    mutate,
  } = useSWR(
    `${endpoint}?section=${section}&page=${page}${section === "loans" ? "&loanStatus=" + loanStatus : ""}`,
    fetcher,
    {
      revalidateOnFocus: true,
      shouldRetryOnError: false,
      refreshInterval: 60000,
    },
  );
  useEffect(() => {
    if (loadError?.status === 401) router.replace("/staff/login");
  }, [loadError, router]);
  const assessmentRetry = useRef<{ key: string; id: string } | null>(null);
  const submit = async () => {
    if (busy.current || !loan) return;
    const deciding = canDecide && recommendation !== "more_information";
    if (deciding && (!review?.loan || reviewError || !confirmed)) {
      setError("Load and confirm the loan details before deciding.");
      return;
    }
    busy.current = true;
    setPending(true);
    setError("");
    try {
      const key = JSON.stringify([
        loan.id,
        recommendation,
        notes,
        review?.loan?.updated_at,
      ]);
      if (assessmentRetry.current?.key !== key)
        assessmentRetry.current = { key, id: crypto.randomUUID() };
      const response = await fetch(
        deciding ? "/api/staff/loan-decisions" : "/api/staff/recommendations",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            requestId: assessmentRetry.current.id,
            loanId: loan.id,
            recommendation,
            action: recommendation,
            expectedUpdatedAt:
              review?.loan?.updated_at || review?.loan?.created_at,
            confirmed,
            notes,
          }),
        },
      );
      const result = await response.json();
      if (!response.ok) throw Error(result.error);
      toast.success(result.message);
      setLoan(null);
      setNotes("");
      void mutate();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Recommendation unavailable.",
      );
    } finally {
      busy.current = false;
      setPending(false);
    }
  };
  const rows = (data?.rows || []).filter((row: any) =>
    JSON.stringify(row).toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <main
      className={`mx-auto max-w-[1500px] px-4 py-7 sm:px-8 lg:px-10 lg:py-10 ${ownerView ? "" : "lg:ml-64"}`}
    >
      <header className="mb-7 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[.18em] text-teal-700">
            {organizationName}
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
            {section === "overview"
              ? `Welcome, ${name.split(" ")[0] || "colleague"}`
              : views[section].title}
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
            {views[section].subtitle}
          </p>
        </div>
        <Button
          variant="outline"
          className="rounded-full bg-white"
          disabled={isValidating}
          onClick={() => mutate()}
        >
          <RefreshCw
            className={`mr-2 h-4 w-4 ${isValidating ? "animate-spin" : ""}`}
          />
          Refresh
        </Button>
      </header>
      {loadError && (
        <div
          role="alert"
          className="mb-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
        >
          {loadError.message}{" "}
          <button className="ml-3 underline" onClick={() => mutate()}>
            Try again
          </button>
        </div>
      )}
      {isLoading && !data ? (
        <SectionLoading label="Loading your workspace" />
      ) : !data ? null : (
        <>
          {(section === "overview" || section === "reports") && (
            <>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {data.metrics.map((metric: any) => (
                  <div
                    key={metric.label}
                    className="rounded-2xl border bg-white p-6"
                  >
                    <p className="text-xs text-slate-500">{metric.label}</p>
                    <p className="mt-4 text-3xl font-semibold text-slate-900">
                      {metric.value === null
                        ? "Unavailable"
                        : metric.value.toLocaleString()}
                    </p>
                    <p className="mt-2 text-xs text-slate-400">
                      Current cooperative records
                    </p>
                  </div>
                ))}
              </div>
              <div className="mt-7 grid gap-5 xl:grid-cols-[1.6fr_1fr]">
                <section className="rounded-2xl border bg-white p-6">
                  <h2 className="font-semibold">Continue your work</h2>
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    {(
                      [
                        {
                          section: "support",
                          href: "/staff/live-support",
                          label: "Member support queue",
                          icon: Users,
                        },
                        {
                          section: "members",
                          href: "/staff/members",
                          label: "Member directory",
                          icon: Users,
                        },
                        {
                          section: "loans",
                          href: "/staff/loan-control",
                          label: "Loan requests",
                          icon: Landmark,
                        },
                        {
                          section: "transactions",
                          href: "/staff/transactions",
                          label: "Payment records",
                          icon: ReceiptText,
                        },
                        {
                          section: "audit",
                          href: "/staff/audit",
                          label: "Activity review",
                          icon: ShieldCheck,
                        },
                      ] as const
                    )
                      .filter((item) =>
                        staffCan({ role: role, duties }, item.section),
                      )
                      .map((item) => (
                        <Link
                          key={item.href}
                          href={item.href}
                          className="flex items-center justify-between rounded-xl border p-4 text-sm transition hover:border-teal-600"
                        >
                          <span className="flex items-center gap-3">
                            <item.icon className="h-4 w-4 text-teal-700" />
                            {item.label}
                          </span>
                          <ArrowRight className="h-4 w-4 text-slate-400" />
                        </Link>
                      ))}
                  </div>
                </section>
                <section className="rounded-2xl bg-teal-950 p-6 text-white">
                  <p className="text-[10px] uppercase tracking-[.16em] text-teal-300">
                    Your responsibility
                  </p>
                  <h2 className="mt-3 text-lg font-semibold">
                    {duties
                      ? dutyLabel(duties)
                      : isStaffRole(role)
                        ? STAFF_ROLES[role].label
                        : "Staff"}
                  </h2>
                  <p className="mt-3 text-sm leading-6 text-teal-100">
                    {duties
                      ? duties.map((d) => DUTIES[d].description).join(" ")
                      : isStaffRole(role)
                        ? STAFF_ROLES[role].description
                        : ""}
                  </p>
                  <p className="mt-5 border-t border-white/15 pt-4 text-xs leading-5 text-teal-200">
                    Approval, funding and repayment are separate actions. Your
                    role never grants access to payment keys or member wallet
                    debits.
                  </p>
                </section>
              </div>
            </>
          )}
          {section !== "overview" && section !== "reports" && (
            <section className="overflow-hidden rounded-2xl border bg-white">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b p-5">
                <div>
                  <h2 className="font-semibold">{views[section].title}</h2>
                  <p className="mt-1 text-xs text-slate-500">
                    {data.count.toLocaleString()} records
                    {["audit", "transactions"].includes(section)
                      ? ` · last ${data.days} days`
                      : ""}{" "}
                    · 25 per page
                  </p>
                </div>
                {data.canExport &&
                  !ownerView &&
                  ["audit", "transactions"].includes(section) && (
                    <a
                      className="text-xs font-medium text-teal-800 underline"
                      href={`/api/staff/export/${section === "audit" ? "system-logs" : "transactions"}?page=${page}`}
                    >
                      Export this page (CSV)
                    </a>
                  )}
                {section === "loans" && (
                  <select
                    aria-label="Loan status"
                    value={loanStatus}
                    onChange={(event) => {
                      setLoanStatus(event.target.value);
                      setPage(1);
                    }}
                    className="rounded-md border bg-white p-2 text-sm"
                  >
                    <option value="pending">Pending review</option>
                    <option value="approved">
                      Approved · awaiting funding
                    </option>
                    <option value="active">Active loans</option>
                    <option value="disbursed">Disbursed</option>
                    <option value="defaulted">Overdue / defaulted</option>
                    <option value="rejected">Rejected</option>
                    <option value="completed">Completed</option>
                    <option value="all">All loans</option>
                  </select>
                )}
                <Input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  aria-label="Filter this page"
                  placeholder="Filter this page…"
                  className="max-w-xs"
                />
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[650px] text-left text-sm">
                  <thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500">
                    <tr>
                      {(section === "members"
                        ? ["Member", "Contact", "Status", "Joined"]
                        : section === "loans"
                          ? [
                              "Member & purpose",
                              "Amount",
                              "Outstanding",
                              "Status",
                              "Action",
                            ]
                          : section === "transactions"
                            ? [
                                "Date & reference",
                                "Description",
                                "Amount",
                                "Status",
                              ]
                            : ["Time", "Actor", "Event", "Outcome & source"]
                      ).map((label) => (
                        <th key={label} className="px-5 py-4 font-medium">
                          {label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row: any) => (
                      <tr
                        key={row.id}
                        className="border-t border-slate-100 align-top"
                      >
                        {section === "members" ? (
                          <>
                            <td className="px-5 py-4">
                              <p className="font-medium">{row.full_name}</p>
                              <p className="mt-1 text-xs text-slate-400">
                                {row.member_id}
                              </p>
                            </td>
                            <td className="px-5 py-4 text-slate-500">
                              {row.email || "Restricted"}
                              <br />
                              {row.phone || ""}
                            </td>
                            <td className="px-5 py-4">{status(row.status)}</td>
                            <td className="px-5 py-4 text-xs text-slate-500">
                              {time(row.created_at)}
                            </td>
                          </>
                        ) : section === "loans" ? (
                          <>
                            <td className="max-w-xs px-5 py-4">
                              <p className="font-medium">
                                {row.members?.full_name || "Member"}
                              </p>
                              <p className="mt-1 text-xs text-slate-500">
                                {row.loan_types?.name} · {row.purpose}
                              </p>
                            </td>
                            <td className="px-5 py-4">
                              {memberMoney(row.loan_amount)}
                            </td>
                            <td className="px-5 py-4">
                              {["active", "disbursed", "defaulted"].includes(
                                row.status,
                              )
                                ? memberMoney(row.balance)
                                : "Not funded"}
                            </td>
                            <td className="px-5 py-4">{status(row.status)}</td>
                            <td className="px-5 py-4">
                              {row.status === "pending" &&
                              staffCan({ role: role, duties }, "recommend") ? (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => {
                                    setLoan(row);
                                    setError("");
                                    setNotes("");
                                    setRecommendation("more_information");
                                    setConfirmed(false);
                                  }}
                                >
                                  {canDecide
                                    ? "Review & decide"
                                    : "Assess request"}
                                </Button>
                              ) : (
                                <span className="text-xs text-slate-400">
                                  {row.status === "approved"
                                    ? "Next: owner funding review"
                                    : "Read only"}
                                </span>
                              )}
                              {staffCan(
                                { role: role, duties },
                                "recommend",
                              ) && <LoanAssessmentHistory loanId={row.id} />}
                            </td>
                          </>
                        ) : section === "transactions" ? (
                          <>
                            <td className="px-5 py-4">
                              <p className="text-xs">{time(row.created_at)}</p>
                              <p className="mt-1 max-w-[200px] break-all text-[10px] text-slate-400">
                                {row.reference_number || row.id}
                              </p>
                            </td>
                            <td className="max-w-xs px-5 py-4 text-slate-500">
                              {row.description || row.transaction_type}
                              <span className="mt-1 block text-xs text-slate-400">
                                {row.member_id
                                  ? "Member wallet"
                                  : "Cooperative ledger"}
                              </span>
                            </td>
                            <td className="px-5 py-4 font-medium">
                              {memberMoney(row.amount)}
                            </td>
                            <td className="px-5 py-4">{status(row.status)}</td>
                          </>
                        ) : (
                          <>
                            <td className="px-5 py-4 text-xs">
                              {time(row.created_at)}
                            </td>
                            <td className="px-5 py-4 text-xs text-slate-500">
                              {row.actor_email || "System"}
                            </td>
                            <td className="max-w-md px-5 py-4">
                              <p>{row.event}</p>
                              {row.details?.notes && (
                                <p className="mt-2 text-xs leading-5 text-slate-500">
                                  {row.details.recommendation}:{" "}
                                  {row.details.notes}
                                </p>
                              )}
                            </td>
                            <td className="px-5 py-4">
                              {status(row.outcome)}
                              <p className="mt-2 text-xs text-slate-400">
                                {row.ip_address || "IP unavailable"} ·{" "}
                                {row.ip_source}
                              </p>
                              <ClientDevice userAgent={row.user_agent} />
                              {isSignInEvent(row.event) && (
                                <SignInLocation
                                  value={row.details?.login_location}
                                />
                              )}
                            </td>
                          </>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {rows.length === 0 && (
                <p className="p-12 text-center text-sm text-slate-500">
                  {search
                    ? "No matching records on this page."
                    : "No records to display."}
                </p>
              )}
              <footer className="flex items-center justify-between border-t p-5 text-xs text-slate-500">
                <span>
                  Page {page} of {Math.max(1, Math.ceil(data.count / 25))}
                </span>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page === 1 || isValidating}
                    onClick={() => {
                      setPage(page - 1);
                      setSearch("");
                    }}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page * 25 >= data.count || isValidating}
                    onClick={() => {
                      setPage(page + 1);
                      setSearch("");
                    }}
                  >
                    Next
                  </Button>
                </div>
              </footer>
            </section>
          )}
        </>
      )}
      <Dialog
        open={Boolean(loan)}
        onOpenChange={(open) => {
          if (!open && !busy.current) setLoan(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {canDecide ? "Review loan request" : "Loan assessment"}
            </DialogTitle>
            <DialogDescription>
              {canDecide
                ? "Approve or reject the request after reviewing its recorded terms. Approved loans proceed to cooperative owner funding review. No funds move at this step."
                : "Document your recommendation for the cooperative owner."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm">
              {loan?.members?.full_name} · {memberMoney(loan?.loan_amount)}
            </p>
            {loan && <LoanAssessments loanId={loan.id} />}
            {reviewError ? (
              <p role="alert" className="text-sm text-red-700">
                Loan details could not be loaded.{" "}
                <button
                  className="underline"
                  onClick={() => void reloadReview()}
                >
                  Retry
                </button>
              </p>
            ) : !review ? (
              <p className="text-sm text-slate-500">
                Loading application details…
              </p>
            ) : (
              <section className="rounded-lg border bg-slate-50 p-4 text-sm space-y-2">
                <h3 className="font-semibold">Recorded application</h3>
                <p>
                  {review.member.full_name} · {review.member.member_id} ·{" "}
                  {review.member.status}
                </p>
                <p>
                  {review.member.email} · {review.member.phone}
                </p>
                <p>{review.loan.applicant_address || review.member.address}</p>
                <p>Occupation: {review.member.occupation || "Not provided"}</p>
                <p>
                  Declared monthly income:{" "}
                  {review.loan.monthly_income == null &&
                  review.member.monthly_income == null
                    ? "Not provided"
                    : memberMoney(
                        review.loan.monthly_income ??
                          review.member.monthly_income,
                      )}
                </p>
                <p>
                  Principal: {memberMoney(review.loan.loan_amount)} · Interest:{" "}
                  {review.loan.interest_rate}% · Duration:{" "}
                  {review.loan.duration_months} months
                </p>
                <p>
                  Total repayment: {memberMoney(review.loan.total_amount)} ·
                  Monthly instalment: {memberMoney(review.loan.monthly_payment)}
                </p>
                <p className="whitespace-pre-wrap">
                  Purpose: {review.loan.purpose}
                </p>
                {review.loan.guarantor_name && (
                  <p>
                    Guarantor: {review.loan.guarantor_name} ·{" "}
                    {review.loan.guarantor_phone}
                  </p>
                )}
                {review.loan.guarantor2_name && (
                  <p>
                    Second guarantor: {review.loan.guarantor2_name} ·{" "}
                    {review.loan.guarantor2_phone}
                  </p>
                )}
                {review.loan.additional_notes && (
                  <p className="whitespace-pre-wrap">
                    Applicant notes: {review.loan.additional_notes}
                  </p>
                )}
              </section>
            )}
            <div className="space-y-2">
              <Label htmlFor="staff-recommend">Review outcome</Label>
              <select
                id="staff-recommend"
                value={recommendation}
                disabled={pending}
                onChange={(event) => setRecommendation(event.target.value)}
                className="w-full rounded-md border p-2"
              >
                <option value="more_information">
                  Record follow-up assessment
                </option>
                <option value="approve">
                  {canDecide
                    ? "Approve · send for funding review"
                    : "Recommend approval"}
                </option>
                <option value="reject">
                  {canDecide ? "Reject application" : "Recommend rejection"}
                </option>
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="staff-notes">Assessment notes</Label>
              <Textarea
                id="staff-notes"
                value={notes}
                disabled={pending}
                minLength={10}
                maxLength={1000}
                onChange={(event) => setNotes(event.target.value)}
                placeholder="Explain eligibility, affordability and any concerns."
              />
            </div>
            {canDecide && recommendation !== "more_information" && (
              <label className="flex items-start gap-3 text-sm">
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(event) => setConfirmed(event.target.checked)}
                  disabled={pending || !review || !!reviewError}
                />
                <span>
                  I have reviewed the application and recorded terms. Rejection
                  notes will be visible to the member.
                </span>
              </label>
            )}
            {error && (
              <p role="alert" className="text-sm text-red-700">
                {error}
              </p>
            )}
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              disabled={pending}
              onClick={() => setLoan(null)}
            >
              Cancel
            </Button>
            <Button
              disabled={
                pending ||
                notes.trim().length < 10 ||
                (canDecide &&
                  recommendation !== "more_information" &&
                  (!confirmed || !review || !!reviewError))
              }
              onClick={submit}
            >
              {pending
                ? "Submitting…"
                : canDecide && recommendation !== "more_information"
                  ? "Confirm decision"
                  : "Save assessment"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}
