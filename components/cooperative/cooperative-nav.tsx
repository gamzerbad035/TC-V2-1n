"use client";
import { useApplicationPathname } from "@/components/auth/portal-host";
import { queueAuthNotice } from "@/lib/auth-feedback";
import { useSignOutConfirmation } from "@/components/shared/use-sign-out-confirmation";
import type { User } from "@supabase/supabase-js";
import type { Organization } from "@/lib/types";
import Link from "@/components/shared/navigation-link";

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { useEffect, useState } from "react";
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
  Inbox,
  Headphones,
  Bell,
  Search,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  SUBSCRIPTION_PLANS,
  type SubscriptionPlan,
} from "@/lib/utils/subscription";
import { toast } from "sonner";
const links = [
  { path: "", label: "Dashboard", icon: LayoutDashboard, group: "Workspace" },
  {
    path: "/inbox",
    label: "Inbox",
    icon: MessageSquare,
    group: "Workspace",
  },

  {
    path: "/support",
    label: "Account support",
    icon: Headphones,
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
    paid: true,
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
  const paid =
    (plan?.tier === "standard" || plan?.tier === "premium") &&
    (!organization?.subscription_status ||
      organization.subscription_status === "active") &&
    (!organization?.subscription_end_date ||
      Date.parse(organization.subscription_end_date) > Date.now());
  const name = organization?.name || organizationName || "Cooperative";
  const currentPath =
    pathname === "/auth/cooperative/dashboard" ? "/auth/cooperative" : pathname;
  const dashboard = currentPath === "/auth/cooperative";
  const [notifications, showNotifications] = useState(false);
  useEffect(() => {
    function close(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
        setFilter("");
        showNotifications(false);
      }
    }
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, []);
  const [preview, setPreview] = useState(""),
    [count, setCount] = useState(0),
    [latest, setLatest] = useState<
      { key: string; date: string; title: string }[]
    >([]);
  useEffect(() => {
    let alive = true;
    function refresh() {
      fetch("/api/cooperative/inbox?summary=1")
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (alive) {
            setCount(d?.unread || 0);
            setLatest(d?.latest || []);
          }
        })
        .catch(() => {});
    }
    refresh();
    const timer = window.setInterval(() => {
      if (!document.hidden) refresh();
    }, 60000);
    window.addEventListener("inbox-change", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      alive = false;
      window.clearInterval(timer);
      window.removeEventListener("inbox-change", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  const matches = links.filter((l) =>
    l.label.toLowerCase().includes(filter.trim().toLowerCase()),
  );
  const visible = links.filter((l) => !l.paid || paid),
    locked = links.filter((l) => l.paid && !paid);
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
          id="cooperative-menu"
          className={`cooperative-sidebar fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-slate-100 bg-white text-[#062363] transition-transform lg:visible lg:translate-x-0 ${open ? "visible translate-x-0" : "invisible -translate-x-full"}`}
        >
          <div className="flex h-[78px] shrink-0 items-center gap-2 px-5">
            <Link
              href="/auth/cooperative"
              className="flex items-center gap-2 text-lg font-semibold tracking-tight text-[#062363]"
              onClick={() => setOpen(false)}
            >
              <img
                src="/coovantaos-mark.png"
                width="37"
                height="37"
                alt=""
                className="size-10 object-contain"
              />
              <span>
                Coovanta<span className="text-[#0055e7]">OS</span>
                <span className="block text-[10px] font-medium uppercase tracking-[.18em] text-slate-500">
                  Cooperative
                </span>
              </span>
            </Link>
            <button
              className="ml-auto lg:hidden"
              aria-label="Close cooperative navigation"
              onClick={() => setOpen(false)}
            >
              <X size={19} />
            </button>
          </div>
          <nav
            aria-label="Cooperative navigation"
            className="min-h-0 flex-1 overflow-y-auto pb-4 [scrollbar-width:thin]"
          >
            {visible.map((l, i) => {
              const href = "/auth/cooperative" + l.path;
              const Icon = l.icon;

              const active =
                currentPath === href ||
                (l.path === "/members" && pathname.startsWith(href + "/")) ||
                (l.path === "/settings" && pathname.startsWith(href + "/"));
              return (
                <div key={href}>
                  {(i === 0 || visible[i - 1].group !== l.group) && (
                    <p className="mb-2 mt-4 px-6 text-[10px] font-semibold uppercase tracking-[.18em] text-slate-500">
                      {l.group}
                    </p>
                  )}
                  <Link
                    href={href}
                    onClick={() => setOpen(false)}
                    aria-current={active ? "page" : undefined}
                    className={`relative flex min-h-10 items-center gap-3 px-6 py-2 text-[13px] transition-colors ${active ? "bg-blue-50 font-semibold text-[#0055e7] before:absolute before:left-0 before:h-8 before:w-1 before:rounded-r-full before:bg-blue-600" : "text-slate-600 hover:bg-slate-50 hover:text-blue-700"}`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {l.label}
                    {l.path === "/members" && pendingCount > 0 ? (
                      <span className="ml-auto rounded bg-amber-100 px-1.5 text-xs text-amber-800">
                        {pendingCount}
                      </span>
                    ) : null}
                  </Link>
                </div>
              );
            })}
            {!!locked.length && (
              <details className="mx-4 mt-4 rounded-xl border border-blue-100 bg-blue-50/50 p-3 text-[13px]">
                <summary className="cursor-pointer font-medium text-blue-800">
                  Explore upgrades ({locked.length})
                </summary>
                {locked.map((item) => (
                  <button
                    className="mt-2 flex w-full items-center gap-2 rounded-lg py-2 text-left text-slate-600 hover:text-blue-700"
                    key={item.path}
                    onClick={() => setPreview(item.label)}
                  >
                    <Lock size={14} />
                    {item.label}
                  </button>
                ))}
              </details>
            )}
          </nav>
          <div className="shrink-0 border-t border-slate-100 px-6 py-4">
            <p
              className="truncate text-sm font-medium text-slate-900"
              title={name}
            >
              {name}
            </p>
            <Link
              href="/auth/cooperative/subscription"
              className="mt-1 block truncate text-xs text-blue-700"
            >
              {plan?.name || "Subscription"} · Manage plan
            </Link>
            <p className="mt-1 truncate text-xs text-slate-500">
              {user?.email || "Administrator"}
            </p>
            <button
              disabled={busy}
              onClick={logout}
              className="mt-3 flex items-center gap-2 text-xs text-slate-600 hover:text-blue-700"
            >
              <LogOut size={14} />
              {busy ? "Signing out…" : "Sign out securely"}
            </button>
          </div>
        </aside>
        <Dialog open={!!preview} onOpenChange={(v) => !v && setPreview("")}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{preview}</DialogTitle>
              <DialogDescription>
                Available on Standard and Premium. Compare plans to see pricing
                and team limits.
              </DialogDescription>
            </DialogHeader>
            <Button asChild>
              <Link
                href="/auth/cooperative/subscription"
                onClick={() => {
                  setOpen(false);
                  setPreview("");
                }}
              >
                Compare plans
              </Link>
            </Button>
          </DialogContent>
        </Dialog>

        <header className="console-topbar sticky top-0 z-30 flex h-[76px] items-center justify-between gap-3 bg-[#f4f6fa]/95 px-4 backdrop-blur sm:px-8">
          <div className="flex min-w-0 items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              className="shrink-0 lg:hidden"
              aria-expanded={open}
              aria-controls="cooperative-menu"
              aria-label="Open cooperative navigation"
              onClick={() => setOpen(true)}
            >
              <Menu size={20} />
            </Button>
            <div
              className="relative min-w-0 max-sm:focus-within:absolute max-sm:focus-within:right-4 max-sm:focus-within:left-16 max-sm:focus-within:z-10"
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget)) setFilter("");
              }}
            >
              <Search
                size={17}
                className="pointer-events-none absolute top-3 left-4 text-slate-500"
              />
              <input
                type="search"
                aria-label="Find a workspace page"
                placeholder="Search"
                onKeyDown={(event) => {
                  if (event.key === "Escape") event.currentTarget.blur();
                }}
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                className="h-10 w-full rounded-full bg-white pr-3 pl-11 text-base shadow-sm outline-blue-600 max-[370px]:placeholder:text-transparent sm:w-80 sm:text-sm"
              />
              {filter.trim() && (
                <div className="absolute top-12 left-0 max-h-72 w-64 max-w-[75vw] overflow-y-auto rounded-2xl border bg-white p-2 text-sm shadow-lg sm:w-80">
                  {!matches.length && (
                    <p role="status" className="p-3 text-slate-500">
                      No matching pages
                    </p>
                  )}
                  {matches.map((item) =>
                    item.paid && !paid ? (
                      <button
                        key={item.path}
                        className="flex w-full items-center gap-2 rounded-xl p-2.5 hover:bg-slate-50"
                        onClick={() => {
                          setPreview(item.label);
                          setFilter("");
                        }}
                      >
                        <Lock size={14} />
                        {item.label}
                      </button>
                    ) : (
                      <Link
                        key={item.path}
                        href={"/auth/cooperative" + item.path}
                        onClick={() => setFilter("")}
                        className="flex items-center gap-2 rounded-xl p-2.5 hover:bg-blue-50"
                      >
                        <item.icon size={16} />
                        {item.label}
                      </Link>
                    ),
                  )}
                </div>
              )}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <Link
              href="/auth/cooperative/inbox"
              className="relative grid size-10 place-items-center rounded-full bg-white text-[#062363] shadow-sm"
              aria-label={"Inbox, " + count + " unread"}
            >
              <Inbox size={19} />
              {count > 0 && (
                <span className="absolute -right-1 -top-1 min-w-4 rounded-full bg-blue-700 px-1 text-center text-[10px] font-semibold leading-4 text-white">
                  {count > 99 ? "99+" : count}
                </span>
              )}
            </Link>
            {dashboard && latest.length > 0 && (
              <div
                className="relative"
                onBlur={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget))
                    showNotifications(false);
                }}
              >
                <button
                  aria-expanded={notifications}
                  aria-label="Latest notifications"
                  className="grid size-10 place-items-center rounded-full bg-white text-blue-700 shadow-sm"
                  onClick={() => showNotifications(!notifications)}
                >
                  <Bell size={17} />
                </button>
                {notifications && (
                  <section
                    aria-label="Unread notifications"
                    className="absolute -right-11 top-12 max-h-[65vh] w-[min(360px,calc(100vw-32px))] overflow-auto rounded-2xl border bg-white p-4 text-sm shadow-lg"
                  >
                    <h2 className="mb-2 font-semibold">Latest notifications</h2>
                    {latest.map((m) => (
                      <Link
                        className="block border-t py-3 [overflow-wrap:anywhere] hover:text-blue-700"
                        key={m.key}
                        href={
                          "/auth/cooperative/inbox?message=" +
                          encodeURIComponent(m.key)
                        }
                      >
                        {m.title}
                        <time className="mt-1 block text-xs text-slate-500">
                          {new Date(m.date).toLocaleString("en-GB", {
                            dateStyle: "medium",
                            timeStyle: "short",
                            timeZone: "Africa/Lagos",
                          })}{" "}
                          WAT
                        </time>
                      </Link>
                    ))}
                    <Link
                      href="/auth/cooperative/inbox"
                      className="text-blue-700"
                    >
                      View inbox ({count})
                    </Link>
                  </section>
                )}
              </div>
            )}
            <span
              className="hidden max-w-44 truncate text-xs text-slate-600 md:block"
              title={name}
            >
              {organization?.cooperative_id || name}
            </span>
            <Link
              href="/auth/cooperative/settings"
              aria-label="Cooperative settings"
              title={name}
              className="grid size-10 place-items-center rounded-full bg-[#062363] text-sm font-semibold text-white"
            >
              {name.trim().slice(0, 2).toUpperCase()}
            </Link>
          </div>
        </header>
      </>
    </>
  );
}
