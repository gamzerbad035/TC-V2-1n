import type { MemberFunds } from "@/lib/dashboard-member-deposits";
import { ArrowDownLeft } from "lucide-react";
import { InboxButton } from "@/components/cooperative/inbox-preview";
import Link from "@/components/shared/navigation-link";
import {
  ArrowUpRight,
  CreditCard,
  ArrowUpFromLine,
  ArrowRight,
  FileText,
  UserCheck,
  Plus,
  Wallet,
  Settings2,
  Inbox,
  Users,
  PiggyBank,
  Headphones,
} from "lucide-react";
import { staffSubscriptionActive } from "@/lib/staff-permissions";
import {
  SUBSCRIPTION_PLANS,
  type SubscriptionPlan,
} from "@/lib/utils/subscription";
import type { ReactNode } from "react";
import type { RegistrationSeries } from "@/lib/registration-series";
import { circle, panel, title, Distribution, StatCard } from "./fernly";
import { RegistrationChart } from "./registration-chart";
const root = "/auth/cooperative";
const money = (value: number | null) =>
  value === null
    ? "Unavailable"
    : new Intl.NumberFormat("en-NG", {
        style: "currency",
        currency: "NGN",
        maximumFractionDigits: 2,
      }).format(value);
const date = (s?: string | null) =>
  s && Number.isFinite(Date.parse(s))
    ? new Date(s).toLocaleDateString("en-GB", {
        timeZone: "Africa/Lagos",
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "Not set";
function Status({ value }: { value: string }) {
  const positive = ["active", "approved", "completed", "trial"].includes(value);
  return (
    <span
      className={
        "max-w-[42%] rounded-xl px-2 py-1 text-xs capitalize " +
        (positive
          ? "bg-emerald-50 text-emerald-800"
          : "bg-amber-50 text-amber-800")
      }
    >
      {value.replaceAll("_", " ")}
    </span>
  );
}
export interface OverviewOrganization {
  id: string;
  name: string;
  cooperative_id: string;
  status: string;
  subscription_status: string;
  billing: string;
  created_at?: string;
  subscription_end_date?: string | null;
}
export interface CooperativeOverviewProps {
  organization: {
    name: string;
    cooperative_id: string;
    status?: string;
    subscription_plan?: string;
    subscription_status: string;
    subscription_end_date?: string | null;
  };
  stats: {
    queue?: import("@/lib/cooperative-work-queue").WorkQueue;
    totalMembers: number | null;
    activeMembers?: number | null;
    activeLoans: number | null;
    totalSavings: number | null;
    pendingApplications: number | null;
    pendingMembers: number | null;
    testMode?: boolean;
    walletBalance: number | null;
  };
  recentMembers:
    | { id: string; full_name: string; member_id: string; status: string }[]
    | null;
  error?: boolean;
  series?: RegistrationSeries | null;
  notices?: ReactNode;
  invite?: ReactNode;
  funds?: MemberFunds;
}
export function CooperativeOverview({
  organization: org,
  stats: s,
  recentMembers,
  error,
  series,
  notices,
  invite,
  funds,
}: CooperativeOverviewProps) {
  const plan = SUBSCRIPTION_PLANS[org.subscription_plan as SubscriptionPlan];
  const queue = [
    {
      label: "Member approvals",
      count: s.pendingMembers,
      href: "/membership-approvals",
      icon: UserCheck,
    },
    {
      label: "Loan applications",
      count: s.queue?.applications,
      href: "/loans?stage=applications",
      icon: CreditCard,
    },
    {
      label: "Offers & funding",
      count: s.queue?.offers,
      href: "/loans?stage=funding",
      icon: Wallet,
    },
    {
      label: "Personal withdrawals",
      count: s.queue?.personal,
      href: "/withdrawal-requests",
      icon: PiggyBank,
    },
    {
      label: "Approved for release",
      count: s.queue?.releases,
      href: "/withdrawal-requests?view=release",
      icon: ArrowUpFromLine,
    },
    {
      label: "Programme withdrawals",
      count: s.queue?.programme,
      href: "/savings-requests",
      icon: PiggyBank,
    },
    {
      label: "Service requests",
      count: s.pendingApplications,
      href: "/applications",
      icon: FileText,
    },
    ...(s.queue?.legacy !== 0
      ? [
          {
            label: "Reconcile older requests",
            count: s.queue?.legacy,
            href: "/withdrawal-requests?view=reconcile",
            icon: FileText,
          },
        ]
      : []),
  ].sort((a, b) => Number(!!b.count) - Number(!!a.count));
  const tools = [
    { path: "/wallet", label: "Manage wallet", icon: Wallet },
    { path: "/deposits", label: "Member transactions", icon: ArrowRight },
    {
      path: "/member-savings",
      label: "Member savings",
      icon: PiggyBank,
    },
    { path: "/loans", label: "Loan management", icon: CreditCard },
    { path: "/operations", label: "Cooperative operations", icon: Users },
    { path: "/inbox", label: "Inbox", icon: Inbox },
    ...(staffSubscriptionActive(org)
      ? [
          { path: "/reports", label: "Financial reports", icon: FileText },
          { path: "/staff", label: "Team and permissions", icon: Settings2 },
        ]
      : []),
    { path: "/live-support", label: "Live support", icon: Headphones },
  ];
  return (
    <main className="fy-root mx-auto">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-3xl font-semibold sm:text-[36px]">Dashboard</h1>
          <p className="mt-2 text-sm text-slate-500 [overflow-wrap:anywhere]">
            {org.name} · {org.cooperative_id}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {invite&&<Link href={root + "/invitations"} className="fy-primary">
            <Plus size={18} />
            Invite members
          </Link>}
          {invite}
        </div>
      </header>
      {notices}
      {error && (
        <p
          role="alert"
          className="mb-4 rounded-xl bg-amber-50 p-4 text-sm text-amber-900"
        >
          Some data could not be loaded. Refresh to try again.
        </p>
      )}
      {funds && (
        <section aria-label="Member wallets" className="mb-4 grid min-w-0 overflow-hidden rounded-[20px] border border-slate-200 bg-white md:grid-cols-[minmax(0,1fr)_minmax(0,2.3fr)]">
          <div className="flex flex-col justify-center gap-2 border-b border-blue-100 bg-blue-50/70 px-5 py-4 md:border-r md:border-b-0">
            <h2 className="flex items-center gap-2 text-sm font-medium text-blue-900">
              <Wallet size={17} aria-hidden/> {s.testMode ? "Test member wallets" : "Member wallets"}
            </h2>
            <strong className="text-2xl font-semibold tracking-tight tabular-nums text-[#092560] [overflow-wrap:anywhere] xl:text-3xl">{money(funds.balance)}</strong>
            <p className="text-xs text-slate-600">{s.testMode ? "Simulated balance" : "Combined member balance"}</p>
          </div>
          <div className="min-w-0 px-4 py-3 sm:px-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[15px] font-semibold">{s.testMode ? "Simulated deposits" : "Recent member deposits"}</h2>
              <Link href={root+"/deposits"} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-blue-700 hover:bg-blue-50">
                All transactions <ArrowRight size={14} aria-hidden/>
              </Link>
            </div>
            {funds.deposits === null ? <p role="status" className="py-4 text-sm text-amber-800">Deposit history unavailable. Refresh to try again.</p>
              : !funds.deposits.length ? <p className="py-4 text-sm text-slate-500">No completed member deposits yet.</p>
              : <ul className="mt-1 divide-y divide-slate-100">
                {funds.deposits.map((row,index)=>(
                  <li key={index} className="flex items-center gap-3 py-2.5 last:pb-1">
                    <span className="hidden size-9 shrink-0 place-items-center rounded-full bg-emerald-50 text-emerald-700 sm:grid"><ArrowDownLeft size={18} aria-hidden/></span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold [overflow-wrap:anywhere]">{row.name}</p>
                      <p className="mt-1 text-xs text-slate-500">{row.code} · <time dateTime={row.date}>{new Date(row.date).toLocaleString("en-GB",{day:"numeric",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit",timeZone:"Africa/Lagos"})} WAT</time></p>
                    </div>
                    <div className="max-w-[48%] text-right tabular-nums [overflow-wrap:anywhere]">
                      <p className="text-sm font-semibold text-emerald-700 sm:text-base">+{money(row.net)}</p>
                      <p className="mt-1 text-xs text-slate-500">{row.fee ? money(row.net+row.fee)+" paid · "+money(row.fee)+" fee" : "Credited"}</p>
                    </div>
                  </li>
                ))}
              </ul>}
          </div>
        </section>
      )}
      <div className="fy-grid" aria-label="Cooperative overview">
        <StatCard
          area="s1"
          label="Operating balance"
          value={money(s.walletBalance)}
          note={
            s.testMode ? "Test wallet · Simulated funds" : "Cooperative funds only"
          }
          href={root + "/wallet"}
          hero
        />
        <StatCard
          area="s2"
          label="Members"
          value={s.totalMembers ?? "Unavailable"}
          note={
            s.pendingMembers === null
              ? "Member directory"
              : s.pendingMembers.toLocaleString("en-NG") + " awaiting approval"
          }
          href={root + "/members"}
        />
        <StatCard
          area="s3"
          label="Active loans"
          value={s.activeLoans ?? "Unavailable"}
          note="Active and disbursed"
          href={root + "/loans"}
        />
        <StatCard
          area="s4"
          label="Personal savings"
          value={money(s.totalSavings)}
          note={s.testMode ? "Test savings goals" : "Held in members’ goals"}
          href={root + "/member-savings"}
        />
        <RegistrationChart
          label="Member registrations"
          series={series ?? null}
        />
        <section
          style={{ gridArea: "re" }}
          className={panel + " flex flex-col gap-3"}
        >
          <h2 className={title}>Review queue</h2>
          <div className="divide-y divide-slate-100">
            {queue.map(({ label, count, href, icon: Icon }) => (
              <Link
                key={href}
                href={root + href}
                className="flex items-center gap-2 py-2.5 text-[13px] hover:text-blue-700"
              >
                <Icon className="shrink-0 text-blue-600" size={16} />
                {label}
                <strong
                  className={
                    "ml-auto min-w-6 rounded-md px-1.5 py-0.5 text-center tabular-nums " +
                    (count ? "bg-blue-50 text-blue-800" : "text-slate-500")
                  }
                >
                  {count ?? "—"}
                </strong>
              </Link>
            ))}
          </div>
          {queue.some((x) => x.count == null) ? (
            <p role="status" className="text-xs text-amber-800">
              Some counts are unavailable. Open a queue to check it.
            </p>
          ) : queue.every((x) => !x.count) ? (
            <p className="text-xs text-slate-500">
              No outstanding requests in these queues.
            </p>
          ) : null}
        </section>
        <div className="fy-side">
          <section style={{ gridArea: "pr" }} className={panel + " fy-grow"}>
            <h2 className={title}>Quick actions</h2>
            <div className="mt-3 divide-y divide-slate-100">
              {tools.map(({ path, label, icon: Icon }) =>
                path === "/inbox" ? (
                  <InboxButton
                    key={path}
                    className="flex w-full items-center gap-2.5 py-3 text-[13px] font-medium hover:text-blue-700"
                  >
                    <Icon size={17} className="text-blue-600" />
                    {label}
                    <ArrowRight size={15} className="ml-auto text-slate-400" />
                  </InboxButton>
                ) : (
                  <Link
                    key={path}
                    href={root + path}
                    className="group flex items-center gap-2.5 py-3 text-[13px] font-medium hover:text-blue-700"
                  >
                    <Icon className="shrink-0 text-blue-600" size={17} />
                    {label}
                    <ArrowUpRight
                      size={15}
                      className="ml-auto shrink-0 text-slate-400 group-hover:text-blue-700"
                    />
                  </Link>
                ),
              )}
            </div>
          </section>
          <section
            style={{ gridArea: "tr" }}
            className={panel + " fy-swirl flex min-h-48 flex-col"}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className={title}>Subscription</h2>
              <Status value={org.subscription_status || "Unknown"} />
            </div>
            <p className="mt-5 text-lg font-semibold tracking-tight">
              {plan?.name || "Current plan"}
            </p>
            <p className="mb-5 mt-1 text-xs text-blue-100">
              End date · {date(org.subscription_end_date)}
            </p>
            <Link
              href={root + "/subscription"}
              className="mt-auto flex items-center justify-between gap-2 border-t border-white/20 pt-3 text-sm font-medium"
            >
              View plan and billing
              <ArrowUpRight size={17} />
            </Link>
          </section>
        </div>
        <section style={{ gridArea: "tm" }} className={panel}>
          <div className="flex items-center justify-between gap-2">
            <h2 className={title}>New members</h2>
            <Link
              href={root + "/members"}
              className="text-xs font-medium text-blue-700"
            >
              View all
            </Link>
          </div>
          {recentMembers?.length ? (
            <ul className="mt-3 divide-y divide-slate-100">
              {recentMembers.map((m) => (
                <li key={m.id}>
                  <Link
                    href={root + "/members/" + m.id}
                    className="flex items-center gap-3 py-2.5 hover:text-blue-700"
                  >
                    <span className="grid size-9 shrink-0 place-items-center rounded-full bg-blue-50 text-sm font-semibold text-blue-700">
                      {(m.full_name || "M")
                        .trim()
                        .split(/\s+/)
                        .slice(0, 2)
                        .map((part) => part[0])
                        .join("")
                        .toUpperCase()}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">
                        {m.full_name || "New member"}
                      </span>
                      <span className="block truncate text-xs text-slate-500">
                        {m.member_id}
                      </span>
                    </span>
                    <Status value={m.status || "Unknown"} />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="grid min-h-44 place-content-center justify-items-center gap-3 text-center text-sm text-slate-500">
              <Users size={28} className="text-blue-600" />
              {recentMembers
                ? "New members will appear here when they register."
                : "Could not load recent members."}
            </div>
          )}
        </section>
        {s.totalMembers !== null &&
        s.activeMembers != null &&
        s.pendingMembers !== null &&
        s.totalMembers >= s.activeMembers + s.pendingMembers ? (
          <Distribution
            total={s.totalMembers}
            active={s.activeMembers}
            secondary={s.pendingMembers}
            secondaryLabel="Pending"
            label="Membership"
            href={root + "/members"}
          />
        ) : (
          <section style={{ gridArea: "pg" }} className={panel}>
            <div className="flex items-center justify-between">
              <h2 className={title}>Membership</h2>
              <Link
                className={circle}
                href={root + "/members"}
                aria-label="Manage members"
              >
                <ArrowUpRight size={16} />
              </Link>
            </div>
            <p className="mt-4 text-sm text-slate-500">
              Member status counts could not be loaded.
            </p>
          </section>
        )}
      </div>
    </main>
  );
}
