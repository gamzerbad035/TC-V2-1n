"use client";
import { useApplicationPathname } from "@/components/auth/portal-host";
import { queueAuthNotice } from "@/lib/auth-feedback";
import { toast } from "sonner";
import { useSignOutConfirmation } from "@/components/shared/use-sign-out-confirmation";

import type { User } from "@supabase/supabase-js";
import type { Organization } from "@/lib/types";
import Link from "@/components/shared/navigation-link";
import Image from "next/image";
import { useState, useMemo } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import {
  Users,
  LayoutDashboard,
  Settings,
  LogOut,
  UserIcon,
  CreditCard,
  ArrowDownLeft,
  ClipboardList,
  Menu,
  BarChart3,
  UserCog,
  Activity,
  Wallet,
  MessageSquare,
  Package,
  PiggyBank,
  FileCheck,
} from "lucide-react";

import { getSubscriptionLimits } from "@/lib/utils/subscription-access";
import { SUBSCRIPTION_PLANS } from "@/lib/utils/subscription";

interface OrgNavProps {
  user: User;
  organization: Organization;
}

export function OrgNav({ user, organization }: OrgNavProps) {
  const pathname = useApplicationPathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  const { confirmSignOut, signOutDialog } = useSignOutConfirmation();
  const handleSignOut = async () => {
    if (!(await confirmSignOut())) return;
    try {
      const response = await fetch("/api/account/logout", { method: "POST" });
      if (!response.ok) throw Error("Sign out failed");
      queueAuthNotice("signed_out", "/auth/login");
      window.location.href = "/auth/login";
    } catch {
      toast.error("Unable to sign out. Try again.");
    }
  };

  // Get subscription limits and tier
  const subscriptionPlan = organization.subscription_plan || "trial";
  const limits = useMemo(
    () => getSubscriptionLimits(subscriptionPlan),
    [subscriptionPlan],
  );
  const tier = SUBSCRIPTION_PLANS[subscriptionPlan]?.tier || "trial";

  // All navigation items with feature flags
  const allNavItems = [
    {
      href: "/auth/cooperative",
      label: "Dashboard",
      icon: LayoutDashboard,
      requiresFeature: null,
    },
    {
      href: "/auth/cooperative/members",
      label: "Members",
      icon: Users,
      requiresFeature: null,
    },
    {
      href: "/auth/cooperative/deposits",
      label: "Member transactions",
      icon: ArrowDownLeft,
      requiresFeature: null,
    },
    {
      href: "/auth/cooperative/savings-programs",
      label: "Savings Programs",
      icon: PiggyBank,
      requiresFeature: null,
    },
    {
      href: "/auth/cooperative/savings-requests",
      label: "Savings Requests",
      icon: FileCheck,
      requiresFeature: null,
    },
    {
      href: "/auth/cooperative/wallet",
      label: "Wallet",
      icon: Wallet,
      requiresFeature: null,
    },
    {
      href: "/auth/cooperative/loan-types",
      label: "Products & Services",
      icon: Package,
      requiresFeature: null,
    },
    {
      href: "/auth/cooperative/applications",
      label: "Applications",
      icon: ClipboardList,
      requiresFeature: null,
    },
    {
      href: "/auth/cooperative/sms",
      label: "Send SMS",
      icon: MessageSquare,
      requiresFeature: "sms",
    },
    {
      href: "/auth/cooperative/reports",
      label: "Reports",
      icon: BarChart3,
      requiresFeature: null,
    },
    {
      href: "/auth/cooperative/staff",
      label: "Staff",
      icon: UserCog,
      requiresFeature: "staff",
    },
    {
      href: "/auth/cooperative/staff-monitoring",
      label: "Staff Activity",
      icon: Activity,
      requiresFeature: "staff",
    },
    {
      href: "/auth/cooperative/subscription",
      label: "Subscription",
      icon: CreditCard,
      requiresFeature: null,
    },
  ];

  // Filter navigation items based on subscription plan
  const navItems = useMemo(() => {
    return allNavItems.filter((item) => {
      if (!item.requiresFeature) return true;

      if (item.requiresFeature === "sms") {
        return limits.hasSMSNotifications;
      }

      if (item.requiresFeature === "staff") {
        return limits.hasRoleBasedAccess;
      }

      return true;
    });
  }, [limits, allNavItems]);

  const NavLinks = ({ mobile = false }: { mobile?: boolean }) => (
    <>
      {navItems.map((item) => {
        const Icon = item.icon;
        const isActive = pathname === item.href;
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => mobile && setMobileOpen(false)}
            className={`flex items-center gap-2 text-sm font-medium transition-colors ${
              mobile ? "py-2" : ""
            } ${isActive ? "text-primary" : "text-muted-foreground hover:text-foreground"}`}
          >
            <Icon className="h-4 w-4" />
            {item.label}
          </Link>
        );
      })}
    </>
  );

  return (
    <>
      {signOutDialog}
      <header className="border-b border-border bg-card">
        <div className="container mx-auto flex items-center justify-between px-4 py-4">
          <div className="flex items-center gap-8">
            {/* Mobile menu */}
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger asChild className="xl:hidden">
                <Button variant="ghost" size="icon">
                  <Menu className="h-5 w-5" />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="w-64">
                <div className="mb-6">
                  <Image
                    src="/coovantaos-logo.png"
                    alt="CoovantaOS Logo"
                    width={120}
                    height={32}
                  />
                </div>
                <nav className="flex flex-col gap-2">
                  <NavLinks mobile />
                </nav>
              </SheetContent>
            </Sheet>

            <Link href="/auth/cooperative" className="hidden xl:block">
              <Image
                src="/coovantaos-logo.png"
                alt="CoovantaOS Logo"
                width={120}
                height={32}
              />
            </Link>
            <nav className="hidden items-center gap-3 2xl:gap-5 xl:flex">
              <NavLinks />
            </nav>
          </div>

          <div className="flex items-center gap-4">
            <div className="hidden text-right md:block">
              <p className="text-sm font-medium text-foreground">
                {organization.name}
              </p>
              <p className="text-xs text-muted-foreground">{user.email}</p>
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="rounded-full">
                  <UserIcon className="h-5 w-5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>{organization.name}</DropdownMenuLabel>
                <DropdownMenuLabel className="font-normal text-muted-foreground">
                  {user.email}
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link href="/auth/cooperative/settings">
                    <Settings className="mr-2 h-4 w-4" />
                    Settings
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={handleSignOut}>
                  <LogOut className="mr-2 h-4 w-4" />
                  Sign Out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>
    </>
  );
}
