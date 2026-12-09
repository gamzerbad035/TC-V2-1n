"use client";
import { useApplicationPathname } from "@/components/auth/portal-host";
import { queueAuthNotice } from "@/lib/auth-feedback";

import Link from "@/components/shared/navigation-link";

import { useEffect, useState } from "react";
import {
  MessageCircle,
  LayoutDashboard,
  Wallet,
  PiggyBank,
  Landmark,
  Layers,
  ClipboardList,
  UserRound,
  Menu,
  LogOut,
  ChevronDown,
  Building2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useSignOutConfirmation } from "@/components/shared/use-sign-out-confirmation";
import { toast } from "sonner";

export const memberNavigation = [
  { href: "/member/live-support", label: "Live help", icon: MessageCircle },
  { href: "/member/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/member/wallet", label: "Wallet", icon: Wallet },
  { href: "/member/savings", label: "Savings", icon: PiggyBank },
  { href: "/member/loans", label: "Loans", icon: Landmark },
  { href: "/member/services", label: "Cooperative offers", icon: Layers },
  { href: "/member/applications", label: "Applications", icon: ClipboardList },
  { href: "/member/profile", label: "My profile", icon: UserRound },
];
export function MemberNav({
  member,
  organization,
}: {
  member: any;
  organization?: any;
}) {
  const path = useApplicationPathname();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const { confirmSignOut, signOutDialog } = useSignOutConfirmation();
  useEffect(() => setOpen(false), [path]);
  const name =
    member?.full_name ||
    [member?.first_name, member?.last_name].filter(Boolean).join(" ") ||
    "Member";
  const cooperative =
    organization?.name || member?.organizations?.name || "Your cooperative";
  async function signOut() {
    if (!(await confirmSignOut())) return;
    setBusy(true);
    try {
      const response = await fetch("/api/member/logout", {
        method: "POST",
        credentials: "include",
      });
      if (!response.ok) throw Error();
      queueAuthNotice("signed_out", "/member/login");
      window.location.href = "/member/login";
    } catch {
      toast.error("Unable to sign out. Try again.");
      setBusy(false);
    }
  }
  function links(mobile = false) {
    return memberNavigation.map(({ href, label, icon: Icon }) => {
      const active =
        path === href ||
        path.startsWith(href + "/") ||
        (href === "/member/profile" && path === "/member/complete-profile");
      return (
        <Link
          key={href}
          href={href}
          onClick={() => setOpen(false)}
          aria-current={active ? "page" : undefined}
          className={`flex shrink-0 items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 ${mobile ? "w-full py-3.5" : ""} ${active ? "bg-[#173c3b] text-white shadow-sm" : "text-slate-500 hover:bg-slate-100 hover:text-slate-900"}`}
        >
          <Icon className="h-4 w-4" aria-hidden="true" />
          {label}
        </Link>
      );
    });
  }
  return (
    <>
      {signOutDialog}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur-lg">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden"
              aria-label="Open member navigation"
              onClick={() => setOpen(true)}
            >
              <Menu className="h-5 w-5" />
            </Button>
            <Link
              href="/member/dashboard"
              aria-label="CoovantaOS member overview"
              className="flex items-center gap-2.5"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#173c3b] text-white">
                <Layers className="h-5 w-5" />
              </span>
              <span className="text-lg font-bold tracking-tight text-[#173c3b]">
                trustcoop<span className="ml-1 text-teal-500">.</span>
              </span>
            </Link>
            <div className="ml-3 hidden min-w-0 border-l pl-5 md:block">
              <p className="max-w-64 truncate text-xs font-semibold text-slate-700">
                {cooperative}
              </p>
              <p className="mt-0.5 text-[10px] uppercase tracking-[.15em] text-slate-400">
                Member workspace
              </p>
            </div>
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                aria-label="Member account menu"
                className="h-auto gap-2 px-2"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#edf2e6] font-semibold text-[#173c3b]">
                  {name.charAt(0).toUpperCase()}
                </span>
                <span className="hidden max-w-40 text-left sm:block">
                  <span className="block truncate text-xs font-semibold">
                    {name}
                  </span>
                  <span className="block text-[10px] font-normal text-slate-400">
                    {member?.member_id || "Membership"}
                  </span>
                </span>
                <ChevronDown className="h-3 w-3 text-slate-400" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuItem asChild>
                <Link href="/member/profile">
                  <UserRound className="mr-2 h-4 w-4" />
                  Profile & account
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={busy}
                onClick={signOut}
                className="text-red-700"
              >
                <LogOut className="mr-2 h-4 w-4" />
                {busy ? "Signing out…" : "Sign out"}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <nav
          aria-label="Member navigation"
          className="mx-auto hidden max-w-7xl items-center gap-1 px-6 pb-3 lg:flex"
        >
          {links()}
        </nav>
      </header>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          side="left"
          className="flex w-[min(90vw,340px)] flex-col overflow-y-auto"
        >
          <SheetHeader className="text-left">
            <SheetTitle>Member workspace</SheetTitle>
            <SheetDescription className="flex items-center gap-2">
              <Building2 className="h-4 w-4 shrink-0" />
              {cooperative}
            </SheetDescription>
          </SheetHeader>
          <nav aria-label="Mobile member navigation" className="mt-7 space-y-1">
            {links(true)}
          </nav>
          <div className="mt-auto border-t pt-5">
            <p className="mb-3 text-xs text-slate-500">
              {name} · {member?.member_id}
            </p>
            <Button
              variant="outline"
              onClick={signOut}
              disabled={busy}
              className="w-full justify-start"
            >
              <LogOut className="mr-2 h-4 w-4" />
              {busy ? "Signing out…" : "Sign out"}
            </Button>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
