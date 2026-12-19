"use client";
import { type Duty, dutyLabel, DUTIES } from "@/lib/staff-permissions";
import { useApplicationPathname } from "@/components/auth/portal-host";
import { queueAuthNotice } from "@/lib/auth-feedback";
import Link from "@/components/shared/navigation-link";
import { useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  Landmark,
  ReceiptText,
  ShieldCheck,
  ChartNoAxesCombined,
  Menu,
  LogOut,
  Layers,
  UserRound,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { useSignOutConfirmation } from "@/components/shared/use-sign-out-confirmation";
import {
  staffCan,
  STAFF_ROLES,
  isStaffRole,
  type StaffPermission,
} from "@/lib/staff-permissions";
import { useState } from "react";
import { toast } from "sonner";
const items: {
  href: string;
  label: string;
  permission: StaffPermission;
  icon: typeof Users;
}[] = [
  {
    href: "/staff/live-support",
    label: "Member support",
    permission: "support",
    icon: Users,
  },
  {
    href: "/staff/dashboard",
    label: "Overview",
    permission: "overview",
    icon: LayoutDashboard,
  },
  {
    href: "/staff/members",
    label: "Member directory",
    permission: "members",
    icon: Users,
  },
  {
    href: "/staff/loan-control",
    label: "Loan workspace",
    permission: "loans",
    icon: Landmark,
  },
  {
    href: "/staff/transactions",
    label: "Financial records",
    permission: "transactions",
    icon: ReceiptText,
  },
  {
    href: "/staff/audit",
    label: "Activity & security",
    permission: "audit",
    icon: ShieldCheck,
  },
  {
    href: "/staff/reports",
    label: "Reports",
    permission: "reports",
    icon: ChartNoAxesCombined,
  },
];
export function StaffNav({
  staffName,
  staffEmail,
  staffRole,
  duties,
  organizationName,
}: {
  staffName: string;
  staffEmail: string;
  staffRole: string;
  duties?: Duty[];
  organizationName: string;
}) {
  const path = useApplicationPathname(),
    router = useRouter();
  const [open, setOpen] = useState(false),
    [busy, setBusy] = useState(false);
  const { confirmSignOut, signOutDialog } = useSignOutConfirmation();
  const links = items.filter((item) =>
    staffCan({ role: staffRole, duties }, item.permission),
  );
  const logout = async () => {
    if (busy || !(await confirmSignOut())) return;
    setBusy(true);
    try {
      const response = await fetch("/api/staff/logout", { method: "POST" });
      if (!response.ok) throw Error();
      queueAuthNotice("signed_out", "/staff/login");
      router.replace("/staff/login");
      router.refresh();
    } catch {
      toast.error("Unable to sign out. Please retry.");
    } finally {
      setBusy(false);
    }
  };
  const linkList = (
    <nav aria-label="Staff navigation" className="flex flex-col gap-1">
      {links.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          onClick={() => setOpen(false)}
          aria-current={path === item.href ? "page" : undefined}
          className={`flex items-center gap-3 rounded-xl px-4 py-3 text-sm ${path === item.href ? "bg-teal-900 text-white" : "text-slate-600 hover:bg-slate-100"}`}
        >
          <item.icon className="h-4 w-4" />
          {item.label}
        </Link>
      ))}
      <Link
        href="/staff/profile"
        onClick={() => setOpen(false)}
        aria-current={path === "/staff/profile" ? "page" : undefined}
        className="flex items-center gap-3 rounded-xl px-4 py-3 text-sm text-slate-600 hover:bg-slate-100"
      >
        <UserRound className="h-4 w-4" />
        My account & security
      </Link>
    </nav>
  );
  return (
    <>
      {signOutDialog}
      <header className="sticky top-0 z-30 border-b bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-20 max-w-[1500px] items-center justify-between gap-4 px-5 sm:px-8">
          <Link href="/staff/dashboard" className="flex items-center gap-3">
            <span className="rounded-xl bg-teal-900 p-2.5 text-white">
              <Layers className="h-5 w-5" />
            </span>
            <span>
              <strong className="block text-lg tracking-tight">
                CoovantaOS
              </strong>
              <span className="block text-[10px] uppercase tracking-[.18em] text-slate-500">
                Staff workspace
              </span>
            </span>
          </Link>
          <div className="hidden text-right sm:block">
            <p className="max-w-xs truncate text-sm font-medium">
              {organizationName}
            </p>
            <p className="text-xs text-slate-500">
              {duties
                ? dutyLabel(duties)
                : isStaffRole(staffRole)
                  ? STAFF_ROLES[staffRole].label
                  : "Staff"}
            </p>
          </div>
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button
                variant="outline"
                size="icon"
                className="lg:hidden"
                aria-label="Open staff navigation"
              >
                <Menu className="h-5 w-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-80 p-5">
              <SheetHeader className="mb-6">
                <SheetTitle>{organizationName}</SheetTitle>
              </SheetHeader>
              {linkList}
              <Button
                variant="outline"
                disabled={busy}
                className="mt-6 w-full"
                onClick={logout}
              >
                Sign out
              </Button>
            </SheetContent>
          </Sheet>
        </div>
      </header>
      <aside className="fixed bottom-0 left-0 top-20 hidden w-64 flex-col border-r bg-white px-4 py-6 lg:flex">
        <p className="mb-4 px-4 text-[10px] font-semibold uppercase tracking-[.18em] text-slate-400">
          Your workspace
        </p>
        {linkList}
        <div className="mt-auto border-t px-3 pt-5">
          <p className="truncate text-sm font-medium">{staffName}</p>
          <p className="mt-1 truncate text-xs text-slate-500">{staffEmail}</p>
          <Button
            variant="ghost"
            disabled={busy}
            onClick={logout}
            className="mt-3 w-full justify-start text-slate-500"
          >
            <LogOut className="mr-2 h-4 w-4" />
            Sign out
          </Button>
        </div>
      </aside>
    </>
  );
}
