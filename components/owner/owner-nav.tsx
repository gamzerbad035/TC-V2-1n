"use client";
import { useApplicationPathname } from "@/components/auth/portal-host";
import { queueAuthNotice } from "@/lib/auth-feedback";
import { useSignOutConfirmation } from "@/components/shared/use-sign-out-confirmation";
import type { User } from "@supabase/supabase-js";
import Link from "@/components/shared/navigation-link";
import { useState } from "react";

import {
  Building2,
  UsersRound,
  LayoutDashboard,
  LogOut,
  CheckSquare,
  PlusCircle,
  Settings,
  BarChart3,
  MessageSquare,
  PanelsTopLeft,
  MessageCircle,
  Menu,
  ShieldCheck,
  CreditCard,
  Tags,
  Activity,
  X,
  Inbox,
  Search,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
const items = [
  {
    href: "/auth/super_admin",
    label: "Dashboard",
    icon: LayoutDashboard,
    group: "Workspace",
  },
  {
    href: "/auth/super_admin/organizations",
    label: "Cooperatives",
    icon: Building2,
    group: "Workspace",
  },
  {
    href: "/auth/super_admin/approvals",
    label: "Background checks",
    icon: CheckSquare,
    group: "Workspace",
  },
  {
    href: "/auth/super_admin/create-cooperative",
    label: "Add cooperative",
    icon: PlusCircle,
    group: "Workspace",
  },
  {
    href: "/auth/super_admin/subscriptions",
    label: "Subscriptions",
    icon: CreditCard,
    group: "Operations",
  },
  {
    href: "/auth/super_admin/packages",
    label: "Package pricing",
    icon: Tags,
    group: "Operations",
  },
  {
    href: "/auth/super_admin/tickets",
    icon: Inbox,
    label: "Email & tickets",
    group: "Operations",
  },
  {
    href: "/auth/super_admin/whatsapp",
    label: "WhatsApp inbox",
    icon: MessageCircle,
    group: "Operations",
  },
  {
    href: "/auth/super_admin/live-support",
    label: "Live support",
    icon: MessageSquare,
    group: "Operations",
  },
  {
    href: "/auth/super_admin/support",
    label: "Members & support",
    icon: ShieldCheck,
    group: "Operations",
  },
  {
    href: "/auth/super_admin/reports",
    label: "Reports & insights",
    icon: BarChart3,
    group: "Operations",
  },
  {
    href: "/auth/super_admin/marketing",
    label: "Email & promotions",
    group: "Operations",
    icon: MessageSquare,
  },
  {
    href: "/auth/super_admin/popups",
    label: "Website popups",
    group: "Operations",
    icon: PanelsTopLeft,
  },
  {
    href: "/auth/super_admin/broadcasts",
    label: "Communications",
    icon: MessageSquare,
    group: "Operations",
  },
  {
    href: "/auth/super_admin/team",
    label: "Support team",
    icon: UsersRound,
    group: "Administration",
  },
  {
    href: "/auth/super_admin/activity",
    label: "Access & activity",
    icon: Activity,
    group: "Administration",
  },
  {
    href: "/auth/super_admin/settings",
    label: "Platform settings",
    icon: Settings,
    group: "Administration",
  },
];
export function OwnerNav({
  user,
  pendingCount = 0,
}: {
  user: User;
  pendingCount?: number;
}) {
  const pathname = useApplicationPathname();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [query, search] = useState("");

  const { confirmSignOut, signOutDialog } = useSignOutConfirmation();
  async function logout() {
    if (!(await confirmSignOut())) return;
    setBusy(true);
    try {
      const r = await fetch("/api/super_admin/logout", { method: "POST" });
      if (!r.ok) throw Error();
      queueAuthNotice("signed_out", "/auth/super_admin/login");
      window.location.href = "/auth/super_admin/login";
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
            aria-label="Close navigation"
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-40 bg-slate-950/50 lg:hidden"
          />
        )}
        <aside
          className={`console-sidebar fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-slate-100 bg-white text-[#062363] transition-transform lg:translate-x-0 ${open ? "translate-x-0" : "-translate-x-full"}`}
        >
          <div className="flex h-[78px] shrink-0 items-center gap-2 px-5">
            <Link
              href="/auth/super_admin"
              className="flex items-center gap-2 text-lg font-semibold tracking-tight text-[#062363]"
            >
              <img
                src="/coovantaos-mark.png"
                width="37"
                height="37"
                alt=""
                className="size-10 object-contain"
              />
              <span>
                Coovanta<span className="text-[#0055E7]">OS</span>
                <span className="block text-[10px] font-medium uppercase tracking-[.18em] text-slate-500">
                  Administrative
                </span>
              </span>
            </Link>
            <button
              aria-label="Close navigation"
              className="ml-auto lg:hidden"
              onClick={() => setOpen(false)}
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <nav
            aria-label="Platform navigation"
            className="min-h-0 flex-1 overflow-y-auto pb-4 [scrollbar-width:thin]"
          >
            {items.map((item, index) => {
              const Icon = item.icon;
              const current = pathname === item.href ||
                (item.href !== "/auth/super_admin" && pathname.startsWith(item.href + "/"));
              return (
                <div key={item.href}>
                  {(index === 0 || items[index - 1].group !== item.group) && (
                    <p className="mb-2 mt-4 px-6 text-[10px] font-semibold uppercase tracking-[.18em] text-slate-500">
                      {item.group}
                    </p>
                  )}
                  <Link
                    href={item.href}
                    onClick={() => setOpen(false)}
                    aria-current={current ? "page" : undefined}
                    className={`relative flex min-h-10 items-center gap-3 px-6 py-2 text-[13px] transition-colors ${current ? "bg-blue-50 font-semibold text-[#0055e7] before:absolute before:left-0 before:h-8 before:w-1 before:rounded-r-full before:bg-blue-600" : "text-slate-600 hover:bg-slate-50 hover:text-blue-700"}`}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                    {item.href === "/auth/super_admin/approvals" &&
                    pendingCount > 0 ? (
                      <span className="ml-auto rounded-md bg-amber-400/15 px-1.5 py-0.5 text-xs text-amber-800">
                        {pendingCount}
                      </span>
                    ) : null}
                  </Link>
                </div>
              );
            })}
          </nav>
          <div className="border-t border-slate-100 px-6 py-4">
            <p className="truncate text-sm font-medium text-slate-800">
              {user.email}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Platform administrator · MFA
            </p>
            <button
              onClick={logout}
              disabled={busy}
              className="mt-4 flex items-center gap-2 text-xs text-slate-600 hover:text-blue-700"
            >
              <LogOut className="h-3.5 w-3.5" />
              {busy ? "Signing out…" : "Sign out securely"}
            </button>
          </div>
        </aside>
        <header className="console-topbar sticky top-0 z-30 flex h-[76px] items-center justify-between gap-3 bg-[#f4f6fa]/95 px-4 backdrop-blur sm:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              aria-label="Open navigation"
              onClick={() => setOpen(true)}
              className="lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </Button>
            <div
              className="relative min-w-0"
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget)) search("");
              }}
              onKeyDown={(e) => {
                if (e.key === "Escape") search("");
              }}
            >
              <Search
                size={17}
                className="absolute top-3 left-4 text-slate-500"
              />
              <input
                type="search"
                aria-label="Search administrative pages"
                placeholder="Search pages…"
                value={query}
                onChange={(e) => search(e.target.value)}
                className="h-10 w-full rounded-full bg-white pr-3 pl-11 text-sm shadow-sm outline-blue-600 sm:w-80"
              />
              {query.trim() && (
                <div className="absolute top-12 left-0 max-h-72 w-60 max-w-[75vw] overflow-auto rounded-2xl border bg-white p-2 text-sm shadow-lg sm:w-80">
                  {items
                    .filter((i) =>
                      i.label
                        .toLowerCase()
                        .includes(query.trim().toLowerCase()),
                    )
                    .map((i) => (
                      <Link
                        key={i.href}
                        href={i.href}
                        onClick={() => search("")}
                        className="block rounded-xl p-2.5 hover:bg-blue-50"
                      >
                        {i.label}
                      </Link>
                    ))}
                  <Link
                    className="block break-words rounded-xl bg-blue-50 p-2.5 text-blue-700"
                    href={
                      "/auth/super_admin/tickets?q=" +
                      encodeURIComponent(query.trim())
                    }
                  >
                    Find in tickets
                  </Link>
                </div>
              )}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-3">
            <Link
              href="/auth/super_admin/tickets"
              aria-label="Email and tickets"
              className="grid size-10 place-items-center rounded-full bg-white text-[#062363] shadow-sm"
            >
              <Inbox size={19} />
            </Link>
            <div className="hidden items-center gap-2 text-xs text-slate-600 sm:flex">
              <ShieldCheck className="size-4 text-emerald-600" />
              MFA protected
            </div>
            <span
              className="grid size-10 place-items-center rounded-full bg-[#062363] text-sm font-semibold text-white"
              title={user.email}
            >
              {user.email?.slice(0, 2).toUpperCase()}
            </span>
          </div>
        </header>
      </>
    </>
  );
}
