"use client";
import { useEffect } from "react";
import useSWR from "swr";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  ArrowDownLeft,
  ArrowRight,
  Wallet,
  PiggyBank,
  Landmark,
  RefreshCw,
  Layers,
  CheckCircle2,
  Clock3,
  ClipboardList,
  UserRound,
} from "lucide-react";
import { MemberNav } from "@/components/member/member-nav";
import {
  AnnouncementsFeed,
  type AnnouncementNotice,
} from "@/components/console/announcements-feed";
import { Button } from "@/components/ui/button";
import {
  memberMoney as money,
  loanIsPayable,
  memberStatusLabel,
} from "@/lib/member-dashboard";
interface Dashboard {
  member: { full_name: string; member_id: string; status: string };
  organization: { name: string };
  wallet: { balance: number } | null;
  totals: {
    personal_savings: number;
    programme_savings: number;
    outstanding_loans: number;
    active_loans: number;
    pending_applications: number;
  } | null;
  profileComplete: boolean;
  partialError: boolean;
  announcements: AnnouncementNotice[];
  loans: {
    id: string;
    balance: number;
    status: string;
    next_payment_due_date: string | null;
    loan_types: { name: string } | null;
  }[];
  transactions: {
    id: string;
    amount: number;
    transaction_type: string;
    status: string;
    description: string;
    created_at: string;
    metadata: { direction?: string };
  }[];
  applications: {
    id: string;
    status: string;
    application_date?: string;
    created_at: string;
    cooperative_services?: { service_name: string } | null;
  }[];
  services: {
    id: string;
    service_name: string;
    category: string;
    description: string;
  }[];
  sections?: Record<string, boolean>;
}
async function fetcher(url: string) {
  const r = await fetch(url, { cache: "no-store" });
  const d = await r.json();
  if (!r.ok)
    throw Object.assign(Error(d.error || "Dashboard unavailable"), {
      status: r.status,
    });
  return d as Dashboard;
}
export default function MemberDashboardPage() {
  const router = useRouter();
  const { data, error, isLoading, mutate, isValidating } = useSWR<Dashboard>(
    "/api/member/dashboard",
    fetcher,
    {
      refreshInterval: 60000,
      revalidateOnFocus: true,
      shouldRetryOnError: false,
    },
  );
  useEffect(() => {
    if (error?.status === 401) router.replace("/member/login");
  }, [error, router]);
  if (!data)
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#f6f7f3] p-6">
        <div className="w-full max-w-sm rounded-3xl border bg-white p-9 text-center">
          <Layers className="mx-auto mb-5 h-9 w-9 text-teal-800" />
          <h1 className="text-lg font-semibold">
            {isLoading
              ? "Preparing your workspace…"
              : "Unable to load your overview"}
          </h1>
          <p className="mt-3 text-sm leading-6 text-slate-500">
            {isLoading
              ? "Your balances, requests and cooperative updates."
              : "Please retry. If your session has expired, sign in again."}
          </p>
          {error && (
            <Button className="mt-5" onClick={() => mutate()}>
              Try again
            </Button>
          )}
        </div>
      </main>
    );
  const available = data.wallet?.balance;
  const payable = data.loans.filter((l) => loanIsPayable(l.status));
  const nextLoan = [...payable]
    .filter((l) => l.next_payment_due_date)
    .sort(
      (a, b) =>
        Date.parse(a.next_payment_due_date!) -
        Date.parse(b.next_payment_due_date!),
    )[0];
  const stats = [
    {
      label: "Personal savings",
      value: data.totals?.personal_savings,
      hint: "Your individual goals",
      href: "/member/savings",
      icon: PiggyBank,
    },
    {
      label: "Programme savings",
      value: data.totals?.programme_savings,
      hint: "Held in cooperative programmes",
      href: "/member/savings?tab=programmes",
      icon: Layers,
    },
    {
      label: "Outstanding loans",
      value: data.totals?.outstanding_loans,
      hint: `${data.totals?.active_loans ?? "–"} active loans`,
      href: "/member/loans",
      icon: Landmark,
    },
  ];
  return (
    <div className="min-h-screen bg-[#f6f7f3] text-slate-900">
      <MemberNav member={data.member} organization={data.organization} />
      <main className="mx-auto max-w-7xl px-4 py-7 sm:px-6 sm:py-9">
        <header className="mb-7 flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[.18em] text-slate-400">
              Your membership, at a glance
            </p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
              Welcome back, {data.member.full_name?.split(" ")[0] || "member"}
              <span className="text-teal-600">.</span>
            </h1>
            <p className="mt-2 text-sm text-slate-500">
              Make progress with {data.organization.name}.
            </p>
          </div>
          <Button
            variant="outline"
            className="rounded-full bg-white text-xs"
            onClick={() => mutate()}
            disabled={isValidating}
          >
            <RefreshCw
              className={`mr-2 h-3.5 w-3.5 ${isValidating ? "animate-spin" : ""}`}
            />
            {isValidating ? "Refreshing…" : "Refresh overview"}
          </Button>
        </header>
        {(error || data.partialError) && (
          <div
            role="alert"
            className="mb-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
          >
            Some information is unavailable or could not be refreshed. Retry
            before relying on these balances.
          </div>
        )}
        <div className="grid min-w-0 grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
          <section
            aria-label="Available wallet"
            className="relative overflow-hidden rounded-3xl bg-[#173c3b] p-6 text-white sm:p-8"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full border-[35px] border-white/[.035]"
            />
            <div className="relative flex items-center justify-between">
              <p className="flex items-center gap-2 text-sm text-teal-100/80">
                <Wallet className="h-4 w-4" />
                Available wallet
              </p>
              <span className="rounded-full border border-white/15 px-3 py-1 text-[10px] tracking-widest text-teal-100">
                NGN
              </span>
            </div>
            <p className="relative mt-7 break-words text-4xl font-semibold tracking-tight tabular-nums sm:text-5xl">
              {money(available)}
            </p>
            <p className="mt-3 max-w-md text-xs leading-5 text-teal-100/65">
              Available for eligible wallet payments. Savings and loan balances
              are shown separately.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link
                className="flex items-center gap-2 rounded-xl bg-[#d9ecb5] px-4 py-3 text-xs font-semibold text-[#173c3b]"
                href="/member/wallet"
              >
                <ArrowDownLeft className="h-4 w-4" />
                Add money
              </Link>
              <Link
                className="flex items-center gap-2 rounded-xl border border-white/20 px-4 py-3 text-xs font-medium"
                href="/member/wallet"
              >
                Open wallet
                <ArrowUpRight className="h-4 w-4" />
              </Link>
            </div>
          </section>
          <section className="flex flex-col rounded-3xl border border-slate-200/80 bg-white p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Your next steps</h2>
              <span className="rounded-full bg-[#eef3e8] p-2">
                <CheckCircle2 className="h-4 w-4 text-teal-800" />
              </span>
            </div>
            <div className="mt-4 divide-y divide-slate-100">
              {!data.profileComplete ? (
                <Task
                  href="/member/complete-profile"
                  title="Complete your profile"
                  detail="Add the details needed for applications."
                />
              ) : (
                <Task
                  href="/member/profile"
                  title="Profile ready"
                  detail="Keep your contact and bank details current."
                />
              )}
              <Task
                href="/member/applications"
                title={`${data.totals?.pending_applications ?? "–"} pending service requests`}
                detail="Follow decisions from your cooperative."
              />
              {data.sections?.loans === false ? (
                <p className="py-4 text-xs text-amber-700">
                  Loan information is unavailable. Refresh to retry.
                </p>
              ) : nextLoan ? (
                <Task
                  href="/member/loans"
                  title="Check your next repayment"
                  detail={new Intl.DateTimeFormat("en-NG", {
                    dateStyle: "medium",
                    timeZone: "Africa/Lagos",
                  }).format(new Date(nextLoan.next_payment_due_date!))}
                />
              ) : (
                <Task
                  href="/member/services"
                  title="Explore cooperative offers"
                  detail="Find savings programmes, loans and services."
                />
              )}
            </div>
          </section>
        </div>
        <section
          aria-label="Savings and loans"
          className="my-5 grid gap-4 md:grid-cols-3"
        >
          {stats.map((s) => (
            <Link
              key={s.label}
              href={s.href}
              className="group rounded-2xl border border-slate-200/80 bg-white p-5 transition hover:border-teal-300"
            >
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-xs text-slate-500">
                  <s.icon className="h-4 w-4 text-teal-700" />
                  {s.label}
                </span>
                <ArrowUpRight className="h-3.5 w-3.5 text-slate-300 group-hover:text-teal-700" />
              </div>
              <p className="mt-4 break-words text-2xl font-semibold tabular-nums">
                {money(s.value)}
              </p>
              <p className="mt-1 text-xs text-slate-400">{s.hint}</p>
            </Link>
          ))}
        </section>
        <div className="grid min-w-0 grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
          <div className="min-w-0 space-y-5">
            <section className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white">
              <SectionTitle
                title="Wallet activity"
                detail="Your latest transactions"
                href="/member/wallet"
              />
              <div className="divide-y divide-slate-100">
                {data.sections?.transactions === false ? (
                  <Empty text="Activity could not be loaded. Refresh to retry." />
                ) : data.transactions.length ? (
                  data.transactions.map((t) => (
                    <div
                      key={t.id}
                      className="flex items-center gap-3 px-5 py-4 sm:px-6"
                    >
                      <span
                        className={`rounded-xl p-2.5 ${t.metadata?.direction === "credit" ? "bg-[#edf4e5] text-teal-700" : "bg-slate-50 text-slate-500"}`}
                      >
                        {t.metadata?.direction === "credit" ? (
                          <ArrowDownLeft className="h-4 w-4" />
                        ) : (
                          <ArrowUpRight className="h-4 w-4" />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">
                          {t.description ||
                            t.transaction_type.replaceAll("_", " ")}
                        </p>
                        <p className="mt-1 text-[11px] text-slate-400">
                          {new Date(t.created_at).toLocaleDateString("en-NG", {
                            day: "numeric",
                            month: "short",
                            timeZone: "Africa/Lagos",
                          })}{" "}
                          · <span className="capitalize">{t.status}</span>
                        </p>
                      </div>
                      <p className="shrink-0 text-right text-xs font-semibold tabular-nums sm:text-sm">
                        {t.metadata?.direction === "credit"
                          ? "+"
                          : t.metadata?.direction === "debit"
                            ? "−"
                            : ""}
                        {money(t.amount)}
                      </p>
                    </div>
                  ))
                ) : (
                  <Empty text="Your first wallet transaction will appear here." />
                )}
              </div>
            </section>
            <section className="rounded-3xl border border-slate-200/80 bg-white">
              <SectionTitle
                title="Application tracker"
                detail="Decisions and updates from your cooperative"
                href="/member/applications"
              />
              {data.sections?.applications === false ? (
                <Empty text="Applications are temporarily unavailable." />
              ) : data.applications?.length ? (
                <div className="divide-y divide-slate-100">
                  {data.applications.slice(0, 3).map((a) => (
                    <Link
                      key={a.id}
                      href="/member/applications"
                      className="flex items-center justify-between gap-3 px-6 py-4"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium">
                          {a.cooperative_services?.service_name ||
                            "Service application"}
                        </span>
                        <span className="mt-1 block text-[11px] text-slate-400">
                          View request details
                        </span>
                      </span>
                      <span
                        className={`rounded-full px-3 py-1 text-[10px] font-medium capitalize ${a.status === "approved" ? "bg-teal-50 text-teal-800" : a.status === "rejected" ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-800"}`}
                      >
                        {a.status.replaceAll("_", " ")}
                      </span>
                    </Link>
                  ))}
                </div>
              ) : (
                <Empty text="No service applications yet. Explore what your cooperative offers." />
              )}
            </section>
          </div>
          <aside className="min-w-0 space-y-5">
            <section className="rounded-3xl border border-slate-200/80 bg-white p-6">
              <p className="text-[10px] font-semibold uppercase tracking-[.14em] text-slate-400">
                Membership card
              </p>
              <h2 className="mt-4 text-lg font-semibold">
                {data.organization.name}
              </h2>
              <p className="mt-1 font-mono text-xs text-slate-400">
                {data.member.member_id}
              </p>
              <div className="mt-5 flex items-center gap-2 border-t pt-4 text-xs font-medium text-teal-800">
                <span className="h-1.5 w-1.5 rounded-full bg-teal-600" />
                {memberStatusLabel(data.member.status)}
              </div>
            </section>
            <section className="rounded-3xl bg-[#eaf0df] p-6">
              <Layers className="h-6 w-6 text-teal-800" />
              <h2 className="mt-4 text-lg font-semibold text-[#173c3b]">
                Built around your goals
              </h2>
              <p className="mt-2 text-xs leading-6 text-slate-600">
                Explore the savings programmes, loan products and services your
                cooperative makes available.
              </p>
              <Link
                href="/member/services"
                className="mt-5 inline-flex items-center gap-2 text-xs font-semibold text-teal-900"
              >
                Browse offers
                <ArrowRight className="h-4 w-4" />
              </Link>
            </section>
            <section>
              <h2 className="mb-3 px-1 text-sm font-semibold">
                Cooperative updates
              </h2>
              {data.sections?.announcements === false ? (
                <Empty text="Updates could not be loaded. Refresh to retry." />
              ) : data.announcements?.length ? (
                <AnnouncementsFeed announcements={data.announcements} />
              ) : (
                <div className="rounded-2xl border border-dashed border-slate-200 p-5 text-xs leading-6 text-slate-500">
                  You’re up to date. New cooperative notices will appear here.
                </div>
              )}
            </section>
          </aside>
        </div>
        <footer className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-5 text-[10px] text-slate-400">
          <span>CoovantaOS · Member workspace</span>
          <Link href="/member/profile" className="flex items-center gap-1">
            <UserRound className="h-3 w-3" />
            Manage your membership
          </Link>
        </footer>
      </main>
    </div>
  );
}
function Task({
  href,
  title,
  detail,
}: {
  href: string;
  title: string;
  detail: string;
}) {
  return (
    <Link
      href={href}
      className="group flex items-center justify-between gap-3 py-4"
    >
      <div>
        <p className="text-xs font-semibold text-slate-700">{title}</p>
        <p className="mt-1 text-[11px] leading-5 text-slate-400">{detail}</p>
      </div>
      <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-slate-300 group-hover:text-teal-800" />
    </Link>
  );
}
function SectionTitle({
  title,
  detail,
  href,
}: {
  title: string;
  detail: string;
  href: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-slate-100 p-5 sm:px-6">
      <div>
        <h2 className="text-sm font-semibold">{title}</h2>
        <p className="mt-1 text-[11px] text-slate-400">{detail}</p>
      </div>
      <Link
        href={href}
        className="shrink-0 text-[11px] font-semibold text-teal-800"
      >
        View all
        <ArrowUpRight className="ml-1 inline h-3 w-3" />
      </Link>
    </div>
  );
}
function Empty({ text }: { text: string }) {
  return <p className="p-6 text-xs leading-6 text-slate-400">{text}</p>;
}
