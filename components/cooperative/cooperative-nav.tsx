"use client";
import { useApplicationPathname } from "@/components/auth/portal-host";
import { queueAuthNotice } from "@/lib/auth-feedback";
import { useSignOutConfirmation } from "@/components/shared/use-sign-out-confirmation";
import type { User } from "@supabase/supabase-js";
import type { Organization } from "@/lib/types";
import Link from "@/components/shared/navigation-link";

import { useState } from "react";
import {
  LayoutDashboard,
  Users,
  Wallet,
  CreditCard,
  PiggyBank,
  UserCheck,
  ArrowUpFromLine,
  FileText,
  UserCog,
  MessageSquare,
  Settings,
  Activity,
  Menu,
  X,
  LogOut,
  Lock,
  Building2,
  ChevronRight,
  Search,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  SUBSCRIPTION_PLANS,
  type SubscriptionPlan,
} from "@/lib/utils/subscription";
import { toast } from "sonner";
const links = [
  {
    path: "/live-support",
    label: "Live support",
    icon: MessageSquare,
    group: "Workspace",
  },
  { path: "", label: "Overview", icon: LayoutDashboard, group: "Workspace" },
  {
    path: "/support",
    label: "Account support",
    icon: Users,
    group: "Workspace",
  },
  { path: "/members", label: "Members", icon: Users, group: "Workspace" },
  {
    path: "/applications",
    label: "Applications",
    icon: FileText,
    group: "Workspace",
  },
  {
    path: "/enrollments",
    label: "Enrollments",
    icon: UserCheck,
    group: "Workspace",
  },
  {
    path: "/wallet",
    label: "Cooperative wallet",
    icon: Wallet,
    group: "Finance",
  },
  {
    path: "/deposits",
    label: "Deposit requests",
    icon: Wallet,
    group: "Finance",
  },
  {
    path: "/withdrawal-requests",
    label: "Withdrawals",
    icon: ArrowUpFromLine,
    group: "Finance",
  },
  {
    path: "/loan-types",
    label: "Loan products",
    icon: CreditCard,
    group: "Finance",
  },
  {
    path: "/member-savings",
    label: "Member savings",
    icon: PiggyBank,
    group: "Finance",
  },
  {
    path: "/savings-programs",
    label: "Savings programmes",
    icon: PiggyBank,
    group: "Finance",
  },
  {
    path: "/savings-requests",
    label: "Savings requests",
    icon: FileText,
    group: "Finance",
  },
  {
    path: "/reports",
    label: "Reports",
    icon: FileText,
    group: "Management",
    paid: true,
  },
  {
    path: "/broadcasts",
    label: "Announcements",
    icon: MessageSquare,
    group: "Management",
  },
  {
    path: "/sms",
    label: "SMS messages",
    icon: MessageSquare,
    group: "Management",
    paid: true,
  },
  {
    path: "/staff",
    label: "Staff & roles",
    icon: UserCog,
    group: "Management",
    paid: true,
  },
  {
    path: "/staff-monitoring",
    label: "Staff monitoring",
    icon: Activity,
    group: "Management",
    paid: true,
  },
  {
    path: "/audit-logs",
    label: "Activity history",
    icon: Activity,
    group: "Management",
  },
  {
    path: "/subscription",
    label: "Subscription",
    icon: CreditCard,
    group: "Administration",
  },
  {
    path: "/settings",
    label: "Settings",
    icon: Settings,
    group: "Administration",
  },
];
export function CooperativeNav({
  user,
  organization,
  pendingCount = 0,
  organizationName,
}: {
  user?: User;
  organization?: Organization;
  pendingCount?: number;
  organizationName?: string;
}) {
  const pathname = useApplicationPathname(),
    [open, setOpen] = useState(false),
    [filter, setFilter] = useState(""),
    [busy, setBusy] = useState(false);
  const plan =
    SUBSCRIPTION_PLANS[
      (organization?.subscription_plan || "trial") as SubscriptionPlan
    ];
  const paid = plan?.tier === "standard" || plan?.tier === "premium";
  const name = organization?.name || organizationName || "Cooperative";
  const current = links.find((l) => pathname === "/auth/cooperative" + l.path);
  const visible = links.filter((l) =>
    l.label.toLowerCase().includes(filter.toLowerCase()),
  );
  const { confirmSignOut, signOutDialog } = useSignOutConfirmation();
  async function logout() {
    if (!(await confirmSignOut())) return;
    setBusy(true);
    try {
      const r = await fetch("/api/cooperative/logout", { method: "POST" });
      if (!r.ok) throw Error();
      queueAuthNotice("signed_out", "/auth/login");
      window.location.href = "/auth/login";
    } catch {
      toast.error("Unable to sign out. Try again.");
      setBusy(false);
    }
  }
  return (
    <>
      {signOutDialog}
      <>
        {open && (
          <button
            aria-label="Close cooperative navigation"
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-40 bg-slate-950/50 lg:hidden"
          />
        )}
        <aside
          className={`cooperative-sidebar fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r bg-[#102e33] text-slate-200 transition-transform lg:translate-x-0 ${open ? "translate-x-0" : "-translate-x-full"}`}
        >
          <div className="border-b border-white/10 px-5 py-6">
            <div className="flex items-center gap-3">
              <span className="rounded-xl bg-teal-400/15 p-2 text-teal-300">
                <Building2 className="h-5 w-5" />
              </span>
              <Link
                href="/auth/cooperative"
                className="text-lg font-semibold text-white"
              >
                CoovantaOS
              </Link>
              <button
                className="ml-auto lg:hidden"
                aria-label="Close cooperative navigation"
                onClick={() => setOpen(false)}
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p
              className="mt-4 truncate text-sm font-medium text-white"
              title={name}
            >
              {name}
            </p>
            <p className="mt-1 text-[10px] uppercase tracking-wider text-teal-200/50">
              {organization?.cooperative_id || "Cooperative workspace"}
            </p>
          </div>
          <div className="relative mx-4 mt-4">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
            <input
              aria-label="Find a workspace page"
              placeholder="Find a page…"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              className="h-9 w-full rounded-lg border border-white/10 bg-white/5 pl-9 pr-3 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>
          <nav
            aria-label="Cooperative navigation"
            className="flex-1 overflow-y-auto px-4 pb-5"
          >
            {visible.map((l, i) => {
              const href = "/auth/cooperative" + l.path;
              const Icon = l.icon;
              const locked = l.paid && !paid;
              const active =
                pathname === href ||
                (l.path === "/members" && pathname.startsWith(href + "/")) ||
                (l.path === "/settings" && pathname.startsWith(href + "/"));
              return (
                <div key={href}>
                  {(i === 0 || visible[i - 1].group !== l.group) && (
                    <p className="mb-2 mt-5 px-3 text-[10px] font-semibold uppercase tracking-[.18em] text-teal-100/35">
                      {l.group}
                    </p>
                  )}
                  <Link
                    href={href}
                    onClick={() => setOpen(false)}
                    aria-current={active ? "page" : undefined}
                    className={`mb-1 flex min-h-10 items-center gap-3 rounded-lg px-3 py-2 text-[13px] transition-colors ${active ? "bg-teal-400/15 text-teal-200 ring-1 ring-inset ring-teal-300/20" : "text-slate-400 hover:bg-white/5 hover:text-white"}`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {l.label}
                    {locked ? (
                      <Lock className="ml-auto h-3 w-3 text-slate-500" />
                    ) : l.path === "/members" && pendingCount > 0 ? (
                      <span className="ml-auto rounded bg-amber-300/15 px-1.5 text-xs text-amber-200">
                        {pendingCount}
                      </span>
                    ) : null}
                  </Link>
                </div>
              );
            })}
            {!visible.length && (
              <p className="mt-6 text-center text-xs text-slate-400">
                No matching pages
              </p>
            )}
          </nav>
          <div className="border-t border-white/10 p-5">
            <Link
              href="/auth/cooperative/subscription"
              className="mb-3 block truncate text-xs text-teal-200"
            >
              {plan?.name || "Subscription"} · Manage plan
            </Link>
            <p className="truncate text-xs text-slate-400">
              {user?.email || "Administrator"}
            </p>
            <button
              disabled={busy}
              onClick={logout}
              className="mt-3 flex items-center gap-2 text-xs text-slate-400 hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5" />
              {busy ? "Signing out…" : "Sign out"}
            </button>
          </div>
        </aside>
        <header className="sticky top-0 z-30 flex h-[76px] items-center justify-between gap-3 border-b bg-white/95 px-4 backdrop-blur sm:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden"
              aria-label="Open cooperative navigation"
              onClick={() => setOpen(true)}
            >
              <Menu className="h-5 w-5" />
            </Button>
            <span className="hidden max-w-60 truncate text-sm text-slate-400 sm:inline">
              {name}
            </span>
            <ChevronRight className="hidden h-3.5 w-3.5 text-slate-300 sm:block" />
            <p className="truncate text-sm font-medium text-slate-700">
              {current?.label || "Cooperative workspace"}
            </p>
          </div>
          <Link
            href="/auth/cooperative/broadcasts"
            className="shrink-0 rounded-full border bg-slate-50 px-3 py-1.5 text-xs text-slate-600"
          >
            Announcements
          </Link>
        </header>
      </>
    </>
  );
}

