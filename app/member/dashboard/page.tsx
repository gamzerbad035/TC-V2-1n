"use client";
import { useEffect } from "react";
import useSWR from "swr";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Wallet,
  PiggyBank,
  ArrowUpRight,
  ArrowDownLeft,
  RefreshCw,
  Landmark,
  ArrowRight,
  ClipboardList,
  ShieldCheck,
} from "lucide-react";
import { MemberNav } from "@/components/member/member-nav";
import {
  AnnouncementsFeed,
  type AnnouncementNotice,
} from "@/components/console/announcements-feed";
import { Button } from "@/components/ui/button";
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
    loan_amount: number;
    balance: number;
    status: string;
    monthly_payment: number;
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
}
const money = (n: number) =>
  new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 2,
  }).format(Number(n) || 0);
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
      <main className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <div className="max-w-sm rounded-2xl border bg-white p-8 text-center">
          <Wallet className="mx-auto mb-4 h-8 w-8 text-teal-600" />
          <h1 className="font-semibold">
            {isLoading
              ? "Loading your membership…"
              : "Your dashboard could not be loaded"}
          </h1>
          <p className="mt-2 text-sm leading-6 text-slate-500">
            {error
              ? "Please retry. Your session will redirect to sign in if it has expired."
              : "Getting your balances and cooperative updates."}
          </p>
          {error && (
            <Button onClick={() => mutate()} className="mt-5">
              Try again
            </Button>
          )}
        </div>
      </main>
    );
  const stats = [
    {
      title: "Available wallet",
      value: data.wallet ? money(data.wallet.balance) : "Unavailable",
      detail: "Ready for eligible wallet transactions",
      icon: Wallet,
      link: "/member/wallet",
      accent: true,
    },
    {
      title: "Personal savings",
      value: data.totals ? money(data.totals.personal_savings) : "Unavailable",
      detail: "Your individual savings plans",
      icon: PiggyBank,
      link: "/member/savings",
    },
    {
      title: "Programme savings",
      value: data.totals ? money(data.totals.programme_savings) : "Unavailable",
      detail: "Held in cooperative programmes",
      icon: Landmark,
      link: "/member/savings",
    },
    {
      title: "Loan balance",
      value: data.totals ? money(data.totals.outstanding_loans) : "Unavailable",
      detail: `${data.totals?.active_loans ?? "–"} active loan${data.totals?.active_loans===1?"":"s"}`,
      icon: ClipboardList,
      link: "/member/loans",
    },
  ];
  return (
    <div className="min-h-screen bg-[#f4f7f8]">
      <MemberNav member={data.member} organization={data.organization} />
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[.18em] text-teal-700">
              {data.organization.name} · Member workspace
            </p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
              Hello, {data.member.full_name.split(" ")[0]}
            </h1>
            <p className="mt-2 text-sm text-slate-500">
              Your money, membership and cooperative updates in one place.
            </p>
          </div>
          <Button
            variant="outline"
            onClick={() => mutate()}
            disabled={isValidating}
          >
            <RefreshCw
              className={`mr-2 h-4 w-4 ${isValidating ? "animate-spin" : ""}`}
            />
            Refresh
          </Button>
        </header>
        {(error || data.partialError) && (
          <div
            role="alert"
            className="mb-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
          >
            Some information could not be refreshed. Available balances are
            shown; retry before making a financial decision.
          </div>
        )}
        {!data.profileComplete && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-teal-200 bg-teal-50 p-5">
            <div>
              <h2 className="text-sm font-semibold text-teal-900">
                Complete your membership profile
              </h2>
              <p className="mt-1 text-xs text-teal-800">
                Add your personal and bank details before using services that
                require them.
              </p>
            </div>
            <Button asChild size="sm">
              <Link href="/member/complete-profile">
                Complete profile
                <ArrowRight className="ml-2 h-4 w-4" />
              </Link>
            </Button>
          </div>
        )}
        <AnnouncementsFeed announcements={data.announcements || []} />
        <section
          aria-label="Your balances"
          className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
        >
          {stats.map((s) => (
            <Link
              key={s.title}
              href={s.link}
              className={`rounded-2xl border p-5 transition hover:shadow-md ${s.accent ? "border-teal-900 bg-[#123a3c] text-white" : "border-slate-200 bg-white text-slate-900"}`}
            >
              <div className="flex items-center justify-between gap-2">
                <p
                  className={`text-xs ${s.accent ? "text-teal-100" : "text-slate-500"}`}
                >
                  {s.title}
                </p>
                <s.icon
                  className={`h-5 w-5 ${s.accent ? "text-teal-200" : "text-teal-600"}`}
                />
              </div>
              <p className="mt-5 break-words text-2xl font-semibold tracking-tight tabular-nums">
                {s.value}
              </p>
              <p
                className={`mt-2 text-xs leading-5 ${s.accent ? "text-teal-100/70" : "text-slate-400"}`}
              >
                {s.detail}
              </p>
            </Link>
          ))}
        </section>
        <div className="my-6 grid gap-3 sm:grid-cols-3">
          {[
            {
              label: "Add to wallet",
              hint: "Fund your available balance",
              href: "/member/wallet",
              icon: ArrowDownLeft,
            },
            {
              label: "Explore services",
              hint: "Savings, loans and cooperative offers",
              href: "/member/services",
              icon: Landmark,
            },
            {
              label: "Track applications",
              hint: `${data.totals?.pending_applications ?? "–"} awaiting a decision`,
              href: "/member/applications",
              icon: ClipboardList,
            },
          ].map((a) => (
            <Link
              key={a.href}
              href={a.href}
              className="flex items-center gap-3 rounded-xl border bg-white p-4"
            >
              <a.icon className="h-5 w-5 text-teal-600" />
              <span className="flex-1">
                <span className="block text-sm font-medium">{a.label}</span>
                <span className="mt-1 block text-xs text-slate-500">
                  {a.hint}
                </span>
              </span>
              <ArrowUpRight className="h-4 w-4 text-slate-400" />
            </Link>
          ))}
        </div>
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
          <section className="rounded-2xl border bg-white">
            <div className="flex items-center justify-between border-b p-5">
              <div>
                <h2 className="font-semibold">Recent wallet activity</h2>
                <p className="mt-1 text-xs text-slate-500">
                  Latest eight entries from your wallet
                </p>
              </div>
              <Link
                href="/member/wallet"
                className="text-xs font-medium text-teal-700"
              >
                View all
              </Link>
            </div>
            <div className="divide-y">
              {data.transactions?.length ? (
                data.transactions.map((t) => (
                  <div key={t.id} className="flex items-center gap-3 p-5">
                    <span className="rounded-lg bg-slate-50 p-2">
                      <Wallet className="h-4 w-4 text-slate-500" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">
                        {t.description ||
                          t.transaction_type.replaceAll("_", " ")}
                      </p>
                      <p className="mt-1 text-xs text-slate-400">
                        {new Date(t.created_at).toLocaleDateString()} ·{" "}
                        {t.status}
                      </p>
                    </div>
                    <p className="shrink-0 text-sm font-semibold tabular-nums">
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
                <div className="p-10 text-center">
                  <Wallet className="mx-auto mb-3 h-7 w-7 text-slate-300" />
                  <p className="text-sm text-slate-500">
                    Your wallet activity will appear here.
                  </p>
                </div>
              )}
            </div>
          </section>
          <aside className="space-y-5">
            <section className="rounded-2xl border bg-white p-5">
              <h2 className="font-semibold">Your loan overview</h2>
              {data.loans?.length ? (
                data.loans.map((loan) => (
                  <div
                    key={loan.id}
                    className="mt-4 rounded-xl border bg-slate-50 p-4"
                  >
                    <div className="flex justify-between gap-2 text-sm">
                      <p className="font-medium">
                        {loan.loan_types?.name || "Cooperative loan"}
                      </p>
                      <span className="text-xs capitalize text-slate-500">
                        {loan.status}
                      </span>
                    </div>
                    <p className="mt-3 text-xl font-semibold">
                      {money(loan.balance)}
                      <span className="ml-1 text-xs font-normal text-slate-400">
                        remaining
                      </span>
                    </p>
                    {loan.next_payment_due_date && (
                      <p className="mt-1 text-xs text-slate-500">
                        Next scheduled payment:{" "}
                        {new Date(
                          loan.next_payment_due_date,
                        ).toLocaleDateString()}
                      </p>
                    )}
                  </div>
                ))
              ) : (
                <p className="mt-4 text-sm leading-6 text-slate-500">
                  No loan applications yet. Explore available cooperative
                  products to get started.
                </p>
              )}
              <Button variant="outline" className="mt-5 w-full" asChild>
                <Link href="/member/loans">View loans</Link>
              </Button>
            </section>
            <section className="rounded-2xl border bg-teal-50/50 p-5">
              <div className="flex items-center gap-2 text-sm font-semibold text-teal-900">
                <ShieldCheck className="h-4 w-4" />
                Membership details
              </div>
              <p className="mt-4 text-xs text-slate-500">Member ID</p>
              <p className="mt-1 font-mono text-sm">{data.member.member_id}</p>
              <p className="mt-3 text-xs capitalize text-slate-500">
                Status: {data.member.status}
              </p>
              <Link
                href="/member/profile"
                className="mt-4 inline-block text-xs font-medium text-teal-700"
              >
                Manage profile →
              </Link>
            </section>
          </aside>
        </div>
      </main>
    </div>
  );
}
