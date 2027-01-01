"use client";
import {PortalMark} from "@/components/shared/portal-mark";
import { InboxButton, InboxPreview } from "./inbox-preview";
import { WorkspaceGuide } from "@/components/shared/workspace-guide";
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
  ChevronDown,
  LayoutDashboard,
  Landmark,
  Users,
  Wallet,
  CreditCard,
  PiggyBank,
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
  ArrowRightLeft,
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
  {
    path: "/members",
    label: "Members",
    folder: "Membership",
    icon: Users,
    group: "Workspace",
  },
  {
    path:"/invitations",label:"Invite members",folder:"Membership",group:"Workspace",icon:Users,
  },
  {path:"/membership-approvals",label:"Membership approvals",folder:"Membership",group:"Workspace",icon:Users},
  {path:"/identity-reviews",label:"Identity reviews (KYC)",folder:"Membership",group:"Workspace",icon:Users},
  {path:"/deposit-requests",label:"Virtual accounts",folder:"Wallet & payments",group:"Finance",icon:CreditCard},
  {
    path: "/applications",
    label: "Member services",
    folder: "Membership",
    icon: FileText,
    group: "Workspace",
  },
  {
    path: "/wallet",
    label: "Cooperative wallet",
    folder: "Wallet & payments",
    icon: Wallet,
    group: "Finance",
  },
  {
    path: "/deposits",
    label: "Member transactions",
    folder: "Wallet & payments",
    icon: ArrowRightLeft,
    group: "Finance",
  },
  {
    path: "/loans",
    label: "Loan management",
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
    path: "/operations",
    label: "Cooperative operations",
    icon: Landmark,
    group: "Finance",
  },
  {
    path:"/monthly-summary",label:"Monthly summary",icon:FileText,group:"Management",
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
    folder: "Communications",
    icon: MessageSquare,
    group: "Management",
  },
  {
    path: "/sms",
    label: "SMS messages",
    folder: "Communications",
    icon: MessageSquare,
    group: "Management",
    paid: true,
  },
  {
    path: "/staff",
    label: "Staff & roles",
    folder: "Staff & access",
    icon: UserCog,
    group: "Management",
    paid: true,
  },
  {
    path: "/staff-monitoring",
    label: "Staff monitoring",
    folder: "Staff & access",
    icon: Activity,
    group: "Management",
    paid: true,
  },
  {
    path: "/audit-logs",
    label: "Activity history",
    folder: "Staff & access",
    icon: Activity,
    group: "Management",
  },
  {
    path: "/premium",
    label: "Premium tools",
    icon: Landmark,
    group: "Administration",
    paid: true,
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
  user?: Pick<User, "id" | "email">;
  organization?: Partial<Organization>;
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

  useEffect(() => {
    function close(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
        setFilter("");
      }
    }
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, []);
  const [preview, setPreview] = useState(""),
    [count, setCount] = useState(0);
  useEffect(() => {
    let alive = true;
    function refresh() {
      fetch("/api/cooperative/inbox?summary=1")
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (alive) {
            setCount(d?.unread || 0);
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
  const matches = links.filter(l=>l.path!=="/monthly-summary"||plan?.tier==="basic").filter((l) =>
    (
      l.label + (l.path==="/deposit-requests"?" virtual account account requests personal deposit numbers paystack":l.path==="/identity-reviews"?" verification KYC reviews documents":l.path==="/invitations"?" invitation link registration signup":l.path==="/settings"?" payment gateway keys policies":l.path==="/membership-approvals"?" pending applications":"") +
      " " +
      (l.folder || "") + (l.path === "/premium" ? " branches custom reports logo branding API integrations" : "") +
      (l.path === "/operations"
        ? " share capital dividend payroll contributions welfare fund accounts journal AGM meetings surplus"
        : l.path === "/deposits"
          ? " deposits payments"
          : l.path === "/member-savings"
            ? " savings programmes enrolments enrollments personal withdrawals programme withdrawals savings requests goals schedules"
            : l.path === "/loans"
              ? " lending rules applications eligibility repayments guarantors"
              : l.path === "/applications"
                ? " service applications"
                : l.path === "/members"
                  ? " directory profiles"
                  : "")
    )
      .toLowerCase()
      .includes(filter.trim().toLowerCase()),
  );
  const basic=plan?.tier==="basic" && organization?.subscription_status==="active" && Date.parse(organization.subscription_end_date||"")>Date.now()
  const permitted = (l: (typeof links)[number]) =>l.path==="/monthly-summary"?basic:
    !l.paid || (paid && (l.path !== "/premium" || plan?.tier === "premium"));
  const visible = links.filter(permitted),
    locked = links.filter((l) => l.path!=="/monthly-summary"&&!permitted(l));
  type Item = (typeof links)[number];
  const sections = Array.from(
    new Set(visible.map((l) => l.group)),
    (group) => [group, visible.filter((l) => l.group === group)] as const,
  );
  function isActive(l: Item) {
    const href = "/auth/cooperative" + l.path;
    return (
      currentPath === href ||
      (!!l.path && currentPath.startsWith(href + "/")) ||
      (l.path === "/member-savings" &&
        [
          "/enrollments",
          "/withdrawal-requests",
          "/savings-programs",
          "/savings-requests",
        ].some((path) => currentPath.endsWith(path)))
    );
  }
  function renderLink(l: Item, child = false) {
    const href = "/auth/cooperative" + l.path,
      Icon = l.icon,
      active = isActive(l);
    return (
      <Link
        key={href}
        href={href}
        onClick={() => setOpen(false)}
        aria-current={active ? "page" : undefined}
        className={`relative flex min-h-10 items-center gap-3 py-2 text-[13px] transition-colors ${child ? "pl-5 pr-4" : "px-6"} ${active ? "bg-blue-50 font-semibold text-[#0055e7] before:absolute before:left-0 before:h-8 before:w-1 before:rounded-r-full before:bg-blue-600" : "text-slate-600 hover:bg-slate-50 hover:text-blue-700"}`}
      >
        {!child && <Icon className="size-4 shrink-0" />}
        {l.label}
        {l.path === "/inbox" && count > 0 && (
          <span
            aria-label={count + " unread"}
            className="ml-auto text-xs font-semibold text-blue-700"
          >
            {count}
          </span>
        )}
        {l.path === "/members" && pendingCount > 0 && (
          <span
            aria-label={pendingCount + " pending"}
            className="ml-auto rounded bg-amber-100 px-1.5 text-xs text-amber-800"
          >
            {pendingCount}
          </span>
        )}
      </Link>
    );
  }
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
      <InboxPreview
        onOpen={() => {
          setOpen(false);
          setFilter("");
        }}
      />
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
              <PortalMark area="Cooperative" name={name} />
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
            {sections.map(([section, items]) => (
              <div key={section}>
                <p className="mb-2 mt-4 px-6 text-[10px] font-semibold uppercase tracking-[.18em] text-slate-500">
                  {section}
                </p>
                {items.map((item) => {
                  if (!item.folder) return renderLink(item);
                  const children = items.filter(
                    (l) => l.folder === item.folder,
                  );
                  if (children[0] !== item) return null;
                  if (children.length === 1) return renderLink(item);
                  const Icon = item.icon;
                  const selected = children.some(isActive);
                  return (
                    <details
                      key={item.folder + currentPath}
                      open={selected}
                      className="group"
                    >
                      <summary
                        className={`flex min-h-10 cursor-pointer list-none items-center gap-3 px-6 py-2 text-[13px] hover:bg-slate-50 [&::-webkit-details-marker]:hidden ${selected ? "font-medium text-blue-700" : "text-slate-600"}`}
                      >
                        <Icon size={16} />
                        {item.folder}
                        {item.path === "/members" && pendingCount > 0 && (
                          <span
                            className="rounded bg-amber-100 px-1.5 text-xs text-amber-800 group-open:hidden"
                            aria-label={pendingCount + " pending"}
                          >
                            {pendingCount}
                          </span>
                        )}
                        <ChevronDown
                          size={15}
                          className="ml-auto transition-transform group-open:rotate-180"
                        />
                      </summary>
                      <div className="ml-8 border-l border-slate-200">
                        {children.map((l) => renderLink(l, true))}
                      </div>
                    </details>
                  );
                })}
              </div>
            ))}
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
                {preview === "Premium tools" ? "Available on Premium." : "Available on Standard and Premium."} Compare plans to see pricing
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
                    !permitted(item) ? (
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
            <WorkspaceGuide
              role="cooperative"
              path={currentPath}
              account={user?.id}
              home={dashboard}
              paid={paid} basic={basic}
              premium={paid && plan?.tier === "premium"}
            />
            <InboxButton
              className="relative grid size-10 place-items-center rounded-full bg-white text-[#062363] shadow-sm"
              label={"Inbox, " + count + " unread"}
            >
              <Inbox size={19} />
              {count > 0 && (
                <span className="absolute -right-1 -top-1 min-w-4 rounded-full bg-blue-700 px-1 text-center text-[10px] font-semibold leading-4 text-white">
                  {count > 99 ? "99+" : count}
                </span>
              )}
            </InboxButton>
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
