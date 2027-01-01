"use client";
import {Portrait} from "@/components/member/portrait"
import {PortalMark} from "@/components/shared/portal-mark";
import { WorkspaceGuide } from "@/components/shared/workspace-guide";
import { PageLoading } from '@/components/shared/page-loading';
import { useCooperativePortal, useApplicationPathname } from "@/components/auth/portal-host";
import { queueAuthNotice } from "@/lib/auth-feedback";

import Link from "@/components/shared/navigation-link";

import { useEffect, useState } from "react";
import {
  MessageCircle,
  Users,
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
  ChevronRight,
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
  { href: "/member/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/member/wallet", label: "Wallet", icon: Wallet },
  { href: "/member/savings", label: "Savings", icon: PiggyBank },
  { href: "/member/loans", label: "My loans", icon: Landmark },
  { href: "/member/operations", label: "My cooperative", icon: Users },
  { href: "/member/services", label: "Cooperative offers", icon: Layers },
  { href: "/member/applications", label: "Applications", icon: ClipboardList },
  { href: "/member/profile", label: "My profile", icon: UserRound },
  { href: "/member/live-support", label: "Live help", icon: MessageCircle },
];
function MemberBrand({name}:{name:string}) {
  return (
    <Link
      href="/member/dashboard"
      aria-label="CoovantaOS member overview"
      className="inline-flex items-center gap-2 text-base font-semibold tracking-tight text-[#062363] sm:text-lg"
    >
      <PortalMark area="Member" name={name} />
    </Link>
  );
}
export function MemberNav({
  member,
  organization,
}: {
  member: any;
  organization?: any;
}) {
  const portal=useCooperativePortal()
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
    organization?.name || member?.organizations?.name || portal?.name || "Your cooperative";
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
  const current = memberNavigation.find(
    ({ href }) =>
      path === href ||
      path.startsWith(href + "/") ||
      (href === "/member/profile" && path === "/member/complete-profile"),
  );
  function links() {
    return memberNavigation.map(({ href, label, icon: Icon }) => {
      const active = current?.href === href;
      return (
        <Link
          key={href}
          href={href}
          onClick={() => setOpen(false)}
          aria-current={active ? "page" : undefined}
          className={`relative flex items-center gap-3 rounded-xl px-4 py-3 text-sm transition-colors focus-visible:ring-2 focus-visible:ring-blue-600 ${active ? "bg-blue-50 font-semibold text-[#0055e7]" : "font-medium text-slate-600 hover:bg-slate-50 hover:text-[#062363]"}`}
        >
          <Icon size={18} aria-hidden="true" />
          {label}
        </Link>
      );
    });
  }
  const signOutButton = (
    <button
      disabled={busy}
      onClick={signOut}
      className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium text-slate-600 hover:bg-slate-50"
    >
      <LogOut size={17} />
      {busy ? "Signing out…" : "Sign out"}
    </button>
  );
  return (
    <>
      {signOutDialog}
      <aside className="member-sidebar fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-slate-100 bg-white xl:flex">
        <div className="flex h-[78px] shrink-0 items-center px-6">
          <MemberBrand name={cooperative} />
        </div>
        <nav
          aria-label="Member navigation"
          className="flex-1 space-y-1 overflow-y-auto px-3 py-4"
        >
          <p className="mb-3 px-4 text-[10px] font-semibold uppercase tracking-[.17em] text-slate-500">
            My workspace
          </p>
          {links()}
        </nav>
        <div className="border-t border-slate-100 p-3">
          <p
            className="truncate px-4 pt-2 text-sm font-semibold text-[#062363]"
            title={cooperative}
          >
            {cooperative}
          </p>
          <p className="mb-2 truncate px-4 text-xs text-slate-500">
            {member?.member_id}
          </p>
          {signOutButton}
        </div>
      </aside>
      <header className="sticky top-0 z-30 bg-[#f4f6fa]/95 backdrop-blur-lg">
        <div className="mx-auto flex h-[72px] max-w-[1480px] items-center justify-between gap-2 px-3 sm:px-8">
          <div className="flex min-w-0 items-center gap-2 xl:hidden">
            <Button
              variant="ghost"
              size="icon"
              className="shrink-0 text-[#062363]"
              aria-label="Open member navigation"
              aria-expanded={open}
              onClick={() => setOpen(true)}
            >
              <Menu size={20} />
            </Button>
            <MemberBrand name={cooperative} />
          </div>
          <div className="hidden min-w-0 items-center gap-2 text-sm font-medium text-slate-600 xl:flex">
            <Link href="/member/dashboard" className="hover:text-[#0055e7]">
              Member workspace
            </Link>
            <ChevronRight size={15} className="text-slate-400" />
            <span className="truncate text-[#062363]">
              {current?.label || cooperative}
            </span>
          </div>
          <div className="flex items-center gap-1">
            <WorkspaceGuide
              role="member" paid={portal?.advanced===true}
              path={path}
              account={member?.member_id}
              home={path === "/member/dashboard"}
            />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  aria-label="Member account menu"
                  className="h-auto gap-2 px-2"
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#062363] font-semibold text-white">
                    <Portrait name={name}/>
                  </span>
                  <span className="hidden max-w-40 text-left sm:block">
                    <span className="block truncate text-xs font-semibold">
                      {name}
                    </span>
                    <span className="block text-[11px] font-normal text-slate-500">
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
        </div>
      </header>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          side="left"
          className="flex w-[min(90vw,340px)] flex-col overflow-y-auto bg-white px-3 pb-4"
        >
          <SheetHeader className="text-left">
            <SheetTitle className="sr-only">Member workspace</SheetTitle>
            <MemberBrand name={cooperative} />
            <SheetDescription className="mt-3 flex items-center gap-2 [overflow-wrap:anywhere]">
              <Building2 className="h-4 w-4 shrink-0" />
              {cooperative}
            </SheetDescription>
          </SheetHeader>
          <nav aria-label="Mobile member navigation" className="space-y-1">
            {links()}
          </nav>
          <div className="mt-auto border-t pt-5">
            <p className="mb-3 text-xs text-slate-500">
              {name} · {member?.member_id}
            </p>
            {signOutButton}
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}

export function MemberPageLoading({label}:{label:string}) {
  const cooperative = useCooperativePortal();
  return (
    <div className="min-h-screen bg-[#f4f6fa]">
      <MemberNav member={null} organization={cooperative} />
      <main className="grid min-h-[55vh] place-items-center" aria-busy="true">
        <PageLoading label={label} />
      </main>
    </div>
  );
}
