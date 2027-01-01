"use client";
import { Identity } from "@/components/loans/identity";
import { useEffect, useState } from "react";
import useSWR from "swr";
import Link from "@/components/shared/navigation-link";
import { StatCard, panel, title } from "@/components/dashboard/fernly";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  ArrowDownLeft,
  ArrowRight,
  Wallet,
  PiggyBank,
  Eye,
  EyeOff,
  Plus,
  Megaphone,
  RefreshCw,
  Layers,
  BadgeCheck,
  ClipboardList,
  UserRound,
} from "lucide-react";
import { MemberNav, MemberPageLoading } from "@/components/member/member-nav";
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
  testMode?: boolean;
  pendingGuarantees?: number | null;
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
    application_date: string;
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
  const [hidden, setHidden] = useState(false);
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
  if (!data && isLoading)
    return <MemberPageLoading label="Opening member dashboard" />;
  if (!data)
    return (
      <div className="min-h-screen bg-slate-50"><MemberNav member={null}/><main className="flex min-h-screen items-center justify-center bg-[#f4f6fa] p-6">
        <div className="w-full max-w-sm rounded-3xl border bg-white p-9 text-center">
          <Layers className="mx-auto mb-5 h-9 w-9 text-blue-700" />
          <h1 className="text-lg font-semibold">
            Unable to load your overview
          </h1>
          <p className="mt-3 text-sm leading-6 text-slate-500">
            Please retry. If your session has expired, sign in again.
          </p>
          {error && (
            <Button className="mt-5" onClick={() => mutate()}>
              Try again
            </Button>
          )}
        </div>
      </main></div>
    );
  const available = data.wallet?.balance;
  const payable = data.loans.filter((l) => loanIsPayable(l.status));
  const nextLoan = [...payable]
    .filter(
      (l) =>
        l.next_payment_due_date &&
        Number.isFinite(Date.parse(l.next_payment_due_date)),
    )
    .sort(
      (a, b) =>
        Date.parse(a.next_payment_due_date!) -
        Date.parse(b.next_payment_due_date!),
    )[0];
  const amount = (value: unknown) => {
    const formatted = money(value);
    return hidden && formatted !== "Unavailable" ? "••••••" : formatted;
  };
  const outstanding = data.totals?.active_loans;
  const awaiting = data.loans.filter((l) => l.status === "pending");
  const offers = data.loans.filter((l) => l.status === "approved");
  const pending =
    data.sections?.loans === false || data.totals?.pending_applications == null
      ? null
      : Number(data.totals.pending_applications) + awaiting.length;
  const tracker = [
    ...data.applications.map((a) => ({
      id: "service-" + a.id,
      status: a.status,
      name: a.cooperative_services?.service_name || "Service application",
      date: a.created_at,
      href: "/member/applications",
    })),
    ...[...awaiting, ...offers].map((l) => ({
      id: "loan-" + l.id,
      status: l.status,
      name: l.loan_types?.name || "Loan application",
      date: l.application_date,
      href: "/member/loans?loan=" + encodeURIComponent(l.id),
    })),
  ].sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
  const stats = [
    {
      label: "Available wallet",
      value: available,
      note: data.testMode ? "Test wallet · Simulated funds" : "Open wallet",
      href: "/member/wallet",
    },
    {
      label: "Personal savings",
      value: data.totals?.personal_savings,
      note: "Personal goals",
      href: "/member/savings?tab=personal",
    },
    {
      label: "Programme savings",
      value: data.totals?.programme_savings,
      note: "Cooperative plans",
      href: "/member/savings?tab=programmes",
    },
    {
      label: "Outstanding loans",
      value: data.totals?.outstanding_loans,
      note:
        outstanding == null
          ? "View loans"
          : outstanding +
            (outstanding === 1 ? " active loan" : " active loans"),
      href: "/member/loans",
    },
  ];
  return (
    <div className="min-h-screen bg-[#f4f6fa] text-[#18243b]">
      <MemberNav member={data.member} organization={data.organization} />
      <main className="fy-root mx-auto max-w-[1480px] px-4 pt-3 pb-24 sm:px-8">
        <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0 [overflow-wrap:anywhere]">
            <h1 className="text-3xl font-semibold tracking-tight sm:text-[36px]">
              Welcome back,{" "}
              {data.member.full_name?.trim().split(/\s+/)[0] || "member"}
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              {data.organization.name} · {data.member.member_id}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link className="fy-primary" href="/member/wallet?fund=1">
              <Plus size={17} />
              Add money
            </Link>
            <button
              type="button"
              className="fy-primary fy-ghost"
              onClick={() => setHidden(!hidden)}
              aria-label={hidden ? "Show amounts" : "Hide amounts"}
            >
              {hidden ? <Eye size={17} /> : <EyeOff size={17} />}
              {hidden ? "Show" : "Hide"}
              <span className="hidden sm:inline">amounts</span>
            </button>
            <button
              type="button"
              className="fy-chip grid size-10 place-items-center rounded-full bg-white text-[#062363]"
              aria-label="Refresh overview"
              title="Refresh overview"
              onClick={() => mutate()}
              disabled={isValidating}
            >
              <RefreshCw
                size={16}
                className={isValidating ? "animate-spin" : ""}
              />
            </button>
          </div>
        </header>
        <div className="mb-5"><Identity summary /></div>
        {(error || data.partialError) && (
          <div
            role="alert"
            className="mb-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
          >
            Some information is unavailable or could not be refreshed. Retry
            before relying on these balances.
          </div>
        )}
        <div className="fy-grid">
          {stats.map((item, i) => (
            <StatCard
              key={item.href}
              area={"s" + (i + 1)}
              label={item.label}
              value={amount(item.value)}
              note={item.note}
              href={item.href}
              hero={i === 0}
            />
          ))}
          <section
            style={{ gridArea: "re" }}
            className={panel + " flex flex-col"}
          >
            <h2 className={title}>Your next steps</h2>
            <div className="mt-2 divide-y divide-slate-100">
              {data.pendingGuarantees ? (
                <Task
                  href="/member/loans"
                  title="Review guarantee requests"
                  detail={data.pendingGuarantees + " awaiting your response."}
                />
              ) : data.pendingGuarantees === null ? (
                <Task
                  href="/member/loans"
                  title="Check guarantee requests"
                  detail="The count is currently unavailable."
                />
              ) : null}
              {offers.length > 0 && (
                <Task
                  href="/member/loans?stage=funding"
                  title="Check offers & funding"
                  detail="Review accepted terms or respond to a new offer."
                />
              )}
              {!data.profileComplete ? (
                <Task
                  href="/member/complete-profile"
                  title="Complete your profile"
                  detail="Add your application details."
                />
              ) : (
                <Task
                  href="/member/profile"
                  title="Profile ready"
                  detail="Review your account details."
                />
              )}
              <Task
                href="/member/applications"
                title={
                  pending == null
                    ? "View applications"
                    : pending +
                      (pending === 1 ? " pending request" : " pending requests")
                }
                detail="Track loan and service applications."
              />
              {data.sections?.loans === false ? (
                <p className="py-4 text-xs text-amber-700">
                  Loan information is unavailable. Refresh to retry.
                </p>
              ) : nextLoan ? (
                <Task
                  href={"/member/loans?loan=" + encodeURIComponent(nextLoan.id)}
                  title="Check your next repayment"
                  detail={new Intl.DateTimeFormat("en-NG", {
                    dateStyle: "medium",
                    timeZone: "Africa/Lagos",
                  }).format(new Date(nextLoan.next_payment_due_date!))}
                />
              ) : (
                <Task
                  href="/member/loans"
                  title="My loans"
                  detail="Check loan terms and follow your applications."
                />
              )}
            </div>
          </section>
          <section
            style={{ gridArea: "an" }}
            className={panel + " flex flex-col"}
          >
            <SectionTitle
              title="Wallet activity"
              detail={
                data.testMode
                  ? "Test wallet · Simulated funds"
                  : "Your latest transactions"
              }
              href="/member/wallet"
            />
            <div className="mt-3 max-h-80 flex-1 divide-y divide-slate-100 overflow-auto">
              {data.sections?.transactions === false ? (
                <Empty text="Activity could not be loaded. Refresh to retry." />
              ) : data.transactions.length ? (
                data.transactions.map((t) => (
                  <div
                    key={t.id}
                    className="flex flex-wrap items-center gap-2 py-3 sm:gap-3"
                  >
                    <span
                      className={`rounded-full p-2.5 ${t.metadata?.direction === "credit" ? "bg-blue-50 text-blue-700" : "bg-slate-50 text-slate-500"}`}
                    >
                      {t.metadata?.direction === "credit" ? (
                        <ArrowDownLeft className="h-4 w-4" />
                      ) : (
                        <ArrowUpRight className="h-4 w-4" />
                      )}
                    </span>
                    <div className="min-w-24 flex-1">
                      <p className="truncate text-sm font-medium">
                        {t.description ||
                          t.transaction_type.replaceAll("_", " ")}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-500">
                        {new Date(t.created_at).toLocaleDateString("en-NG", {
                          day: "numeric",
                          month: "short",
                          timeZone: "Africa/Lagos",
                        })}{" "}
                        · <span className="capitalize">{t.status}</span>
                      </p>
                    </div>
                    <p className="ml-auto text-right text-xs font-semibold tabular-nums sm:text-sm">
                      {t.metadata?.direction === "credit"
                        ? "+"
                        : t.metadata?.direction === "debit"
                          ? "−"
                          : ""}
                      {amount(t.amount)}
                    </p>
                  </div>
                ))
              ) : (
                <Empty
                  icon={Wallet}
                  text="Your first wallet transaction will appear here."
                />
              )}
            </div>
          </section>
          <section style={{ gridArea: "tm" }} className={panel}>
            <SectionTitle
              title="Application tracker"
              detail="Decisions and updates from your cooperative"
              href="/member/applications"
            />
            {data.sections?.applications === false ? (
              <Empty text="Applications are temporarily unavailable." />
            ) : tracker.length ? (
              <div className="divide-y divide-slate-100">
                {tracker.slice(0, 3).map((a) => (
                  <Link
                    key={a.id}
                    href={a.href}
                    className="flex items-center justify-between gap-3 py-3"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">
                        {a.name}
                      </span>
                      <span className="mt-1 block text-[11px] text-slate-500">
                        View request details
                      </span>
                    </span>
                    <span
                      className={`rounded-full px-3 py-1 text-[10px] font-medium capitalize ${a.status === "approved" ? "bg-blue-50 text-blue-700" : a.status === "rejected" ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-800"}`}
                    >
                      {a.status.replaceAll("_", " ")}
                    </span>
                  </Link>
                ))}
              </div>
            ) : (
              <Empty
                icon={ClipboardList}
                text={
                  data.sections?.loans === false
                    ? "Loan applications unavailable."
                    : "No recent service requests or open loan applications."
                }
              />
            )}
          </section>
          <div className="fy-side">
            <SavingsBreakdown totals={data.totals} hidden={hidden} />
            <section
              style={{ gridArea: "tr" }}
              className={
                panel +
                " fy-swirl flex min-h-48 flex-col gap-4 [overflow-wrap:anywhere]"
              }
            >
              <h2 className="flex items-center gap-2 text-sm font-medium text-blue-100">
                <BadgeCheck size={17} />
                Membership card
              </h2>
              <div>
                <p className="text-base font-semibold">
                  {data.organization.name}
                </p>
                <p className="mt-1 font-mono text-sm text-blue-100">
                  {data.member.member_id}
                </p>
              </div>
              <Link
                href="/member/profile"
                className="mt-auto flex items-center justify-between gap-2 border-t border-white/20 pt-3 text-xs"
              >
                {memberStatusLabel(data.member.status)}
                <ArrowUpRight size={16} />
              </Link>
            </section>
          </div>
          <section
            style={{ gridArea: "pg" }}
            className={panel + " [overflow-wrap:anywhere]"}
          >
            <h2 className={title + " mb-3"}>Cooperative updates</h2>
            {data.sections?.announcements === false ? (
              <Empty text="Updates could not be loaded. Refresh to retry." />
            ) : data.announcements?.length ? (
              <AnnouncementsFeed announcements={data.announcements} />
            ) : (
              <Empty
                icon={Megaphone}
                text="New notices from your cooperative will appear here."
              />
            )}
          </section>
        </div>
        <footer className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-5 text-[10px] text-slate-500">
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
      className="group flex items-center justify-between gap-2 py-3"
    >
      <div>
        <p className="text-[13px] font-semibold text-slate-800">{title}</p>
        <p className="mt-1 text-xs leading-5 text-slate-500">{detail}</p>
      </div>
      <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-slate-300 group-hover:text-blue-700" />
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
    <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
      <div>
        <h2 className="text-[17px] font-semibold tracking-tight">{title}</h2>
        <p className="mt-1 text-[11px] text-slate-500">{detail}</p>
      </div>
      <Link href={href} className="shrink-0 text-xs font-medium text-blue-700">
        View all
        <ArrowUpRight className="ml-1 inline h-3 w-3" />
      </Link>
    </div>
  );
}
function Empty({ text, icon: Icon }: { text: string; icon?: typeof Wallet }) {
  return (
    <div className="flex min-h-36 flex-col items-center justify-center gap-3 px-2 py-4 text-center text-xs leading-5 text-slate-500">
      {Icon && (
        <span className="grid size-11 place-items-center rounded-full bg-blue-50 text-[#0055e7]">
          <Icon size={21} />
        </span>
      )}
      <p className="max-w-60">{text}</p>
    </div>
  );
}

function SavingsBreakdown({
  totals,
  hidden,
}: {
  totals: Dashboard["totals"];
  hidden: boolean;
}) {
  const personal = Number(totals?.personal_savings);
  const programmes = Number(totals?.programme_savings);
  const total = personal + programmes;
  const available =
    totals?.personal_savings != null &&
    totals.programme_savings != null &&
    Number.isFinite(total) &&
    personal >= 0 &&
    programmes >= 0;
  const showChart = available && total > 0 && !hidden;
  const pct = showChart ? Math.round((100 * personal) / total) : 0;
  return (
    <section
      style={{ gridArea: "pr" }}
      className={panel + " fy-grow flex flex-col gap-4"}
    >
      <h2 className={title}>Savings breakdown</h2>
      <div className="my-auto flex flex-col items-center gap-4">
        <div
          className="grid size-32 place-items-center rounded-full bg-blue-50"
          aria-hidden="true"
          style={
            showChart
              ? {
                  background:
                    "conic-gradient(#0055e7 " +
                    (100 * personal) / total +
                    "%, #00b9f2 0)",
                }
              : undefined
          }
        >
          <div className="grid size-24 place-items-center rounded-full bg-white text-[#0055e7]">
            <PiggyBank size={34} strokeWidth={1.6} />
          </div>
        </div>
        {showChart ? (
          <div className="w-full space-y-2 text-xs">
            {["Personal", "Programme"].map((label, i) => (
              <p key={label} className="flex items-center gap-2">
                <span
                  className={
                    "size-2.5 rounded-full " +
                    (i ? "bg-[#00b9f2]" : "bg-[#0055e7]")
                  }
                />
                {label}
                <strong className="ml-auto">{i ? 100 - pct : pct}%</strong>
              </p>
            ))}
          </div>
        ) : (
          <p className="text-center text-xs leading-5 text-slate-600">
            {!available
              ? "Savings details are unavailable."
              : hidden
                ? "Savings breakdown hidden."
                : "Start a personal goal or join a savings programme."}
          </p>
        )}
      </div>
      <Link
        href="/member/savings?tab=programmes"
        className="fy-primary fy-ghost"
      >
        Savings programmes <ArrowRight size={15} />
      </Link>
    </section>
  );
}
