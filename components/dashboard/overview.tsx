import Link from "next/link";
import {
  ArrowUpRight,
  Building2,
  Users,
  Wallet,
  Landmark,
  Clock3,
  CheckCircle2,
  Plus,
  FileText,
  Settings2,
  ShieldCheck,
} from "lucide-react";
import {staffSubscriptionActive} from "@/lib/staff-permissions";
import type { ReactNode } from "react";
const money = (value: number | null) =>
  value === null
    ? "Unavailable"
    : new Intl.NumberFormat("en-NG", {
        style: "currency",
        currency: "NGN",
        maximumFractionDigits: 2,
      }).format(value);
const number = (value: number) => new Intl.NumberFormat("en-NG").format(value);
const date = (value?: string | null) =>
  value
    ? new Date(value).toLocaleDateString("en-NG", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "Africa/Lagos",
      })
    : "Not set";
export function Metric({
  label,
  value,
  detail,
  icon,
  accent = false,
}: {
  label: string;
  value: string;
  detail: string;
  icon: ReactNode;
  accent?: boolean;
}) {
  return (
    <div
      className={`rounded-2xl border p-5 sm:p-6 ${accent ? "border-indigo-800 bg-[#10134b] text-white" : "border-border bg-card text-card-foreground"}`}
    >
      <div
        className={`flex items-center justify-between text-sm ${accent ? "text-indigo-200" : "text-muted-foreground"}`}
      >
        <span>{label}</span>
        <span
          className={`rounded-xl p-2 ${accent ? "bg-white/10" : "bg-muted"}`}
        >
          {icon}
        </span>
      </div>
      <div
        className={`mt-5 whitespace-nowrap font-semibold tracking-tight tabular-nums ${value.length > 12 ? "text-xl sm:text-2xl" : value.length > 8 ? "text-2xl" : "text-3xl sm:text-4xl"}`}
      >
        {value}
      </div>
      <p
        className={`mt-2 text-xs ${accent ? "text-indigo-200" : "text-muted-foreground"}`}
      >
        {detail}
      </p>
    </div>
  );
}
function Action({
  href,
  title,
  description,
  icon,
}: {
  href: string;
  title: string;
  description: string;
  icon: ReactNode;
}) {
  return (
    <Link
      href={href}
      className="group flex min-w-0 items-center gap-4 rounded-xl border border-border bg-card p-4 transition hover:border-indigo-400 hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500"
    >
      <span className="rounded-xl bg-indigo-500/10 p-3 text-indigo-500">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">{title}</span>
        <span className="mt-1 block text-xs text-muted-foreground">
          {description}
        </span>
      </span>
      <ArrowUpRight className="size-4 shrink-0 text-muted-foreground transition group-hover:text-indigo-500" />
    </Link>
  );
}
function Status({ value }: { value: string }) {
  const positive = ["active", "approved", "completed", "trial"].includes(value);
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium capitalize ${positive ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" : "bg-amber-500/10 text-amber-800 dark:text-amber-300"}`}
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
  created_at?: string;
  subscription_end_date?: string | null;
}
export function PlatformOverview({
  organizations,
  members,
  loans,
  error,
}: {
  organizations: OverviewOrganization[];
  members: number;
  loans: number;
  error?: boolean;
}) {
  const pending = organizations.filter((o) => o.status === "pending").length;
  const active = organizations.filter((o) =>
    ["active", "approved"].includes(o.status),
  ).length;
  const subscriptions = [
    {
      label: "Active",
      count: organizations.filter((o) => o.subscription_status === "active")
        .length,
      color: "bg-indigo-500",
    },
    {
      label: "Trial",
      count: organizations.filter((o) => o.subscription_status === "trial")
        .length,
      color: "bg-cyan-500",
    },
    {
      label: "Awaiting payment",
      count: organizations.filter(
        (o) => o.subscription_status === "pending_payment",
      ).length,
      color: "bg-amber-400",
    },
    {
      label: "Other / expired",
      count: organizations.filter(
        (o) =>
          !["active", "trial", "pending_payment"].includes(
            o.subscription_status,
          ),
      ).length,
      color: "bg-slate-400",
    },
  ];
  return (
    <main className="mx-auto max-w-7xl space-y-7 px-4 py-7 sm:px-6 lg:py-10">
      <header className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-indigo-500">
            CoovantaOS / Platform
          </p>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
            A clear view of your cooperatives.
          </h1>
          <p className="mt-3 text-sm text-muted-foreground">
            Manage your network, review registrations, and keep things moving.
          </p>
        </div>
        <Link
          href="/auth/super_admin/create-cooperative"
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#0055E7] px-5 py-3 text-sm font-medium text-white hover:bg-indigo-900"
        >
          <Plus className="size-4" />
          Create cooperative
        </Link>
      </header>
      {error && (
        <p
          role="alert"
          className="rounded-xl border border-amber-400/40 bg-amber-500/10 p-4 text-sm"
        >
          Some dashboard data could not be loaded. Refresh or check your
          connection; totals may be incomplete.
        </p>
      )}
      <section
        aria-label="Platform totals"
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        <Metric
          accent
          label="Cooperatives"
          value={number(organizations.length)}
          detail={`${number(active)} active or approved`}
          icon={<Building2 className="size-5" />}
        />
        <Metric
          label="Members"
          value={number(members)}
          detail="Across your cooperative network"
          icon={<Users className="size-5" />}
        />
        <Metric
          label="Loans"
          value={number(loans)}
          detail="All loan applications"
          icon={<Landmark className="size-5" />}
        />
        <Metric
          label="Awaiting approval"
          value={number(pending)}
          detail={
            pending
              ? "Registrations ready for review"
              : "Your approval queue is clear"
          }
          icon={<Clock3 className="size-5" />}
        />
      </section>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)]">
        <section className="min-w-0 overflow-hidden rounded-2xl border bg-card">
          <div className="flex items-center justify-between gap-4 border-b p-5 sm:p-6">
            <div>
              <h2 className="text-lg font-semibold">Latest cooperatives</h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Most recently registered first
              </p>
            </div>
            <Link
              href="/auth/super_admin/organizations"
              className="shrink-0 text-sm font-medium text-indigo-500 hover:underline"
            >
              View all <span aria-hidden="true">↗</span>
            </Link>
          </div>
          {organizations.length ? (
            <div className="divide-y">
              {organizations.slice(0, 6).map((org) => (
                <Link
                  href="/auth/super_admin/organizations"
                  key={org.id}
                  className="flex flex-wrap items-center gap-3 p-5 hover:bg-muted/50 sm:flex-nowrap sm:px-6"
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-indigo-500/10 text-sm font-semibold text-indigo-500">
                    {org.name.slice(0, 2).toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{org.name}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {org.cooperative_id} · {date(org.created_at)}
                    </p>
                  </div>
                  <Status value={org.status} />
                </Link>
              ))}
            </div>
          ) : (
            <div className="p-10 text-center">
              <Building2 className="mx-auto size-9 text-muted-foreground" />
              <h3 className="mt-4 font-medium">Your network starts here</h3>
              <p className="mt-2 text-sm text-muted-foreground">
                New cooperatives will appear as they register.
              </p>
            </div>
          )}
        </section>
        <aside className="space-y-5">
          <section className="rounded-2xl border bg-card p-6">
            <div className="flex items-center gap-2">
              <ShieldCheck className="size-5 text-indigo-500" />
              <h2 className="font-semibold">Subscriptions</h2>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Current status across all cooperatives
            </p>
            <div
              className="mt-6 flex h-3 overflow-hidden rounded-full bg-muted"
              aria-hidden="true"
            >
              {subscriptions.map((item) => (
                <span
                  key={item.label}
                  className={item.color}
                  style={{
                    width: `${organizations.length ? (item.count / organizations.length) * 100 : 0}%`,
                  }}
                />
              ))}
            </div>
            <ul className="mt-5 space-y-3">
              {subscriptions.map((item) => (
                <li
                  className="flex items-center gap-2 text-sm"
                  key={item.label}
                >
                  <span className={`size-2 rounded-full ${item.color}`} />
                  <span className="flex-1 text-muted-foreground">
                    {item.label}
                  </span>
                  <strong>{number(item.count)}</strong>
                </li>
              ))}
            </ul>
            <Link
              href="/auth/super_admin/subscriptions"
              className="mt-6 block rounded-lg border py-2.5 text-center text-sm font-medium hover:bg-muted"
            >
              Manage subscriptions
            </Link>
          </section>
          <Action
            href="/auth/super_admin/approvals"
            title={
              pending
                ? `${pending} registration${pending === 1 ? "" : "s"} to review`
                : "All caught up"
            }
            description={
              pending
                ? "Approve or respond to applications"
                : "Review your processed applications"
            }
            icon={
              pending ? (
                <Clock3 className="size-5" />
              ) : (
                <CheckCircle2 className="size-5" />
              )
            }
          />
          <Action
            href="/auth/super_admin/reports"
            title="Platform reports"
            description="Explore activity across your network"
            icon={<FileText className="size-5" />}
          />
        </aside>
      </div>
    </main>
  );
}
export interface CooperativeOverviewProps {
  organization: {
    name: string;
    cooperative_id: string;
    subscription_status: string;
    subscription_end_date?: string | null;
  };
  stats: {
    totalMembers: number;
    activeLoans: number;
    totalSavings: number | null;
    pendingApplications: number;
    pendingMembers: number;
    walletBalance: number | null;
  };
  recentMembers: {
    id: string;
    full_name: string;
    member_id: string;
    status: string;
  }[];
  error?: boolean;
}
export function CooperativeOverview({
  organization: org,
  stats,
  recentMembers,
  error,
}: CooperativeOverviewProps) {
  return (
    <main className="mx-auto max-w-7xl space-y-7 px-4 py-7 sm:px-6 lg:py-10">
      <header className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-indigo-500">
            Cooperative overview · {org.cooperative_id}
          </p>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
            {org.name}
          </h1>
          <p className="mt-3 text-sm text-muted-foreground">
            Your members, money, and next steps. All in one place.
          </p>
        </div>
        <Link
          href="/auth/cooperative/members/new"
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#0055E7] px-5 py-3 text-sm font-medium text-white hover:bg-indigo-900"
        >
          <Plus className="size-4" />
          Add member
        </Link>
      </header>
      {error && (
        <p
          role="alert"
          className="rounded-xl border border-amber-400/40 bg-amber-500/10 p-4 text-sm"
        >
          Some data could not be loaded. Totals may be incomplete. Please
          refresh.
        </p>
      )}
      <section
        aria-label="Cooperative totals"
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        <Metric
          accent
          label="Wallet balance"
          value={money(stats.walletBalance)}
          detail="Cooperative wallet"
          icon={<Wallet className="size-5" />}
        />
        <Metric
          label="Members"
          value={number(stats.totalMembers)}
          detail={`${stats.pendingMembers} awaiting approval`}
          icon={<Users className="size-5" />}
        />
        <Metric
          label="Active loans"
          value={number(stats.activeLoans)}
          detail="Active and disbursed loans"
          icon={<Landmark className="size-5" />}
        />
        <Metric
          label="Total contributions"
          value={money(stats.totalSavings)}
          detail="Recorded in the contributions ledger"
          icon={<Building2 className="size-5" />}
        />
      </section>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <section className="rounded-2xl border bg-card p-5 sm:p-6">
            <h2 className="text-lg font-semibold">Your next steps</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Keep membership and applications moving.
            </p>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <Action
                href="/auth/cooperative/members"
                title={`${stats.pendingMembers} member approvals`}
                description="Review new registrations"
                icon={<Users className="size-5" />}
              />
              <Action
                href="/auth/cooperative/applications"
                title={`${stats.pendingApplications} applications`}
                description="Review pending requests"
                icon={<FileText className="size-5" />}
              />
            </div>
          </section>
          <section className="overflow-hidden rounded-2xl border bg-card">
            <div className="flex items-center justify-between border-b p-5 sm:p-6">
              <div>
                <h2 className="text-lg font-semibold">New members</h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  Latest registrations in your cooperative
                </p>
              </div>
              <Link
                href="/auth/cooperative/members"
                className="text-sm font-medium text-indigo-500 hover:underline"
              >
                View all ↗
              </Link>
            </div>
            {recentMembers.length ? (
              <div className="divide-y">
                {recentMembers.map((member) => (
                  <Link
                    href={`/auth/cooperative/members/${member.id}`}
                    key={member.id}
                    className="flex items-center gap-3 p-5 hover:bg-muted/50 sm:px-6"
                  >
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-indigo-500/10 text-sm font-semibold text-indigo-500">
                      {(member.full_name || "M").slice(0, 2).toUpperCase()}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">
                        {member.full_name || "New member"}
                      </p>
                      <p className="mt-1 font-mono text-xs text-muted-foreground">
                        {member.member_id}
                      </p>
                    </div>
                    <Status value={member.status} />
                  </Link>
                ))}
              </div>
            ) : (
              <div className="p-10 text-center text-sm text-muted-foreground">
                Your newest members will appear here. Add your first member to
                get started.
              </div>
            )}
          </section>
        </div>
        <aside className="space-y-5">
          <section className="rounded-2xl border bg-card p-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-semibold">Your subscription</h2>
              <Status value={org.subscription_status} />
            </div>
            <p className="mt-5 text-xs text-muted-foreground">
              Subscription end date
            </p>
            <p className="mt-1 text-xl font-semibold">
              {date(org.subscription_end_date)}
            </p>
            <Link
              href="/auth/cooperative/subscription"
              className="mt-5 block rounded-lg border py-2.5 text-center text-sm font-medium hover:bg-muted"
            >
              View plan and billing
            </Link>
          </section>
          <section className="space-y-3">
            <h2 className="px-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Everyday tools
            </h2>
            <Action
              href="/auth/cooperative/wallet"
              title="Manage wallet"
              description="Deposits, withdrawals, and balances"
              icon={<Wallet className="size-5" />}
            />
            {staffSubscriptionActive(org) && <><Action
              href="/auth/cooperative/reports"
              title="Financial reports"
              description="Review and export your records"
              icon={<FileText className="size-5" />}
            />
            <Action
              href="/auth/cooperative/staff"
              title="Team and permissions"
              description="Manage the people who help you"
              icon={<Settings2 className="size-5" />}
            /></>}
          </section>
        </aside>
      </div>
    </main>
  );
}
