"use client";
import { useApplicationPathname } from "@/components/auth/portal-host";
import { queueAuthNotice } from "@/lib/auth-feedback";
import { toast } from "sonner";
import { useSignOutConfirmation } from "@/components/shared/use-sign-out-confirmation";

import Link from "@/components/shared/navigation-link";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Home, Users, Settings, Menu, LogOut } from "lucide-react";
import { cn } from "@/lib/utils";

interface StaffNavigationProps {
  slug: string;
  role: "admin" | "loan_officer" | "auditor" | "accountant";
  userName: string;
}

export function StaffNavigation({
  slug,
  role,
  userName,
}: StaffNavigationProps) {
  const pathname = useApplicationPathname();

  const navItems = [
    {
      label: "Dashboard",
      href: `/${slug}/${role === "admin" ? "admin" : role === "loan_officer" ? "loan" : role === "auditor" ? "audit" : "account"}/dashboard`,
      icon: Home,
      roles: ["admin", "loan_officer", "auditor", "accountant"],
    },
    {
      label: "Members",
      href: `/auth/cooperative/members`,
      icon: Users,
      roles: ["admin"],
    },
    {
      label: "Staff",
      href: `/auth/cooperative/staff`,
      icon: Users,
      roles: ["admin"],
    },
    {
      label: "Settings",
      href: `/auth/cooperative/settings`,
      icon: Settings,
      roles: ["admin"],
    },
  ];

  const filteredNavItems = navItems.filter((item) => item.roles.includes(role));

  const { confirmSignOut, signOutDialog } = useSignOutConfirmation();
  const handleLogout = async () => {
    if (!(await confirmSignOut())) return;
    try {
      const response = await fetch("/api/staff/logout", { method: "POST" });
      if (!response.ok) throw Error("Sign out failed");
      queueAuthNotice("signed_out", "/staff/login");
      window.location.href = "/staff/login";
    } catch {
      toast.error("Unable to sign out. Try again.");
    }
  };

  return (
    <>
      {signOutDialog}
      <nav className="border-b bg-white">
        <div className="container mx-auto px-4">
          <div className="flex h-16 items-center justify-between">
            <div className="flex items-center gap-6">
              {/* Mobile Menu */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild className="md:hidden">
                  <Button variant="ghost" size="icon">
                    <Menu className="h-5 w-5" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-48">
                  {filteredNavItems.map((item) => {
                    const Icon = item.icon;
                    return (
                      <DropdownMenuItem key={item.href} asChild>
                        <Link
                          href={item.href}
                          className="flex items-center gap-2"
                        >
                          <Icon className="h-4 w-4" />
                          {item.label}
                        </Link>
                      </DropdownMenuItem>
                    );
                  })}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={handleLogout}
                    className="text-red-600"
                  >
                    <LogOut className="mr-2 h-4 w-4" />
                    Logout
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>

              {/* Desktop Menu */}
              <div className="hidden md:flex items-center gap-1">
                {filteredNavItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = pathname === item.href;
                  return (
                    <Link key={item.href} href={item.href}>
                      <Button
                        variant={isActive ? "secondary" : "ghost"}
                        className={cn("gap-2", isActive && "bg-primary/10")}
                      >
                        <Icon className="h-4 w-4" />
                        {item.label}
                      </Button>
                    </Link>
                  );
                })}
              </div>
            </div>

            {/* User Menu */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="gap-2">
                  <div className="hidden md:block text-right">
                    <div className="text-sm font-medium">{userName}</div>
                    <div className="text-xs text-muted-foreground capitalize">
                      {role.replace("_", " ")}
                    </div>
                  </div>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>My Account</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={handleLogout}
                  className="text-red-600"
                >
                  <LogOut className="mr-2 h-4 w-4" />
                  Logout
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </nav>
    </>
  );
}
