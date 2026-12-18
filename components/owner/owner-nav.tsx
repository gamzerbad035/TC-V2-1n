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
  MessageCircle,
  Menu,
  ShieldCheck,
  CreditCard,
  Tags,
  Activity,
  X,
  ChevronRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
const items = [
  {
    href: "/auth/super_admin",
    label: "Overview",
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
  const active = items.find((i) => i.href === pathname);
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
          className={`console-sidebar fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-slate-800 bg-[#101c32] text-slate-200 transition-transform lg:translate-x-0 ${open ? "translate-x-0" : "-translate-x-full"}`}
        >
          <div className="flex h-24 items-center gap-3 border-b border-white/10 px-6">
            <span className="rounded-xl bg-indigo-500 p-2.5 text-white">
              <ShieldCheck className="h-6 w-6" />
            </span>
            <Link
              href="/auth/super_admin"
              className="text-xl font-semibold tracking-tight text-white"
            >
              CoovantaOS
              <span className="mt-1 block text-[10px] uppercase tracking-[.22em] text-slate-400">
                Platform console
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
            className="flex-1 overflow-y-auto px-4 py-5"
          >
            {items.map((item, index) => {
              const Icon = item.icon;
              return (
                <div key={item.href}>
                  {(index === 0 || items[index - 1].group !== item.group) && (
                    <p className="mb-2 mt-5 px-3 text-[10px] font-semibold uppercase tracking-[.18em] text-slate-500">
                      {item.group}
                    </p>
                  )}
                  <Link
                    href={item.href}
                    onClick={() => setOpen(false)}
                    aria-current={pathname === item.href ? "page" : undefined}
                    className={`mb-1 flex min-h-11 items-center gap-2 rounded-lg px-2.5 py-2.5 text-sm transition-colors ${pathname === item.href ? "bg-indigo-500/20 text-indigo-200 ring-1 ring-inset ring-indigo-400/25" : "text-slate-400 hover:bg-white/5 hover:text-white"}`}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                    {item.href === "/auth/super_admin/approvals" &&
                    pendingCount > 0 ? (
                      <span className="ml-auto rounded-md bg-amber-400/15 px-1.5 py-0.5 text-xs text-amber-300">
                        {pendingCount}
                      </span>
                    ) : null}
                  </Link>
                </div>
              );
            })}
          </nav>
          <div className="border-t border-white/10 p-5">
            <p className="truncate text-sm text-white">{user.email}</p>
            <p className="mt-1 text-xs text-slate-500">
              Platform administrator · MFA
            </p>
            <button
              onClick={logout}
              disabled={busy}
              className="mt-4 flex items-center gap-2 text-xs text-slate-400 hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5" />
              {busy ? "Signing out…" : "Sign out securely"}
            </button>
          </div>
        </aside>
        <header className="console-topbar sticky top-0 z-30 flex h-[76px] items-center justify-between gap-3 border-b bg-white/95 px-4 backdrop-blur sm:px-8">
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
            <span className="hidden text-sm text-slate-400 sm:inline">
              Platform
            </span>
            <ChevronRight className="hidden h-3.5 w-3.5 text-slate-300 sm:block" />
            <span className="truncate text-sm font-medium text-slate-700">
              {active?.label || "Administration"}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-700">
            <ShieldCheck className="h-3.5 w-3.5" />
            MFA protected
          </div>
        </header>
      </>
    </>
  );
}
