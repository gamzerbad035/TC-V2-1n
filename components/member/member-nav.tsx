"use client";
import { useSignOutConfirmation } from "@/components/shared/use-sign-out-confirmation";

import Link from "next/link";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Wallet,
  LayoutDashboard,
  LogOut,
  UserCircle,
  Package,
  FileText,
  Menu,
  X,
  Landmark,
} from "lucide-react";
import { useRouter, usePathname } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

interface MemberNavProps {
  member: any;
  organization?: any;
}

export function MemberNav({ member, organization }: MemberNavProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const { confirmSignOut, signOutDialog } = useSignOutConfirmation();
  const handleSignOut = async () => {
    if (!(await confirmSignOut())) return;
    setLoggingOut(true);
    try {
      const response = await fetch("/api/member/logout", {
        method: "POST",
        credentials: "include",
      });
      if (!response.ok) throw Error("Sign out failed");
      window.location.href = "/member/login";
    } catch (error) {
      toast.error("Unable to sign out. Try again.");
      setLoggingOut(false);
    }
  };

  const navItems = [
    { href: "/member/dashboard", label: "Dashboard", icon: LayoutDashboard },
    { href: "/member/wallet", label: "Wallet", icon: Wallet },
    { href: "/member/finance", label: "Finance", icon: Landmark },
    { href: "/member/services", label: "Services", icon: Package },
    { href: "/member/applications", label: "Applications", icon: FileText },
  ];

  return (
    <>
      {signOutDialog}
      <>
        <header className="sticky top-0 z-50 border-b border-border bg-card">
          <div className="container mx-auto flex items-center justify-between px-4 py-3">
            <div className="flex items-center gap-4 md:gap-6">
              <Link
                href="/member/dashboard"
                className="flex items-center gap-2"
              >
                <Image
                  src="/trustcoop-logo.png"
                  alt="TrustCoop"
                  width={80}
                  height={22}
                  className="md:h-7 md:w-[100px]"
                />
              </Link>

              <nav className="hidden items-center gap-1 lg:flex">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const isActive =
                    pathname === item.href ||
                    pathname.startsWith(item.href + "/");
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                        isActive
                          ? "bg-primary text-primary-foreground"
                          : "text-muted-foreground hover:bg-muted hover:text-foreground"
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      {item.label}
                    </Link>
                  );
                })}
              </nav>
            </div>

            <div className="flex items-center gap-2 md:gap-3">
              {organization && (
                <div className="hidden rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary md:block">
                  {organization.name}
                </div>
              )}

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    className="flex items-center gap-2 px-2 md:px-4"
                  >
                    <div className="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground md:h-8 md:w-8 md:text-sm">
                      {member?.full_name?.charAt(0) ||
                        member?.first_name?.charAt(0) ||
                        "M"}
                    </div>
                    <div className="hidden text-left md:block">
                      <p className="text-sm font-medium">
                        {member?.full_name ||
                          `${member?.first_name} ${member?.last_name}`}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {member?.member_id}
                      </p>
                    </div>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuLabel>
                    <div>
                      <p className="font-medium">
                        {member?.full_name ||
                          `${member?.first_name} ${member?.last_name}`}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {member?.email}
                      </p>
                    </div>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem asChild>
                    <Link
                      href="/member/profile"
                      className="flex items-center gap-2"
                    >
                      <UserCircle className="h-4 w-4" />
                      My Profile
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={handleSignOut}
                    className="text-destructive"
                    disabled={loggingOut}
                  >
                    <LogOut className="mr-2 h-4 w-4" />
                    {loggingOut ? "Signing out..." : "Sign Out"}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>

              <Button
                variant="ghost"
                size="icon"
                className="lg:hidden"
                onClick={() => setMobileOpen(!mobileOpen)}
              >
                {mobileOpen ? (
                  <X className="h-5 w-5" />
                ) : (
                  <Menu className="h-5 w-5" />
                )}
              </Button>
            </div>
          </div>

          {mobileOpen && (
            <div className="border-t border-border bg-card lg:hidden">
              <nav className="container mx-auto flex flex-col px-4 py-2">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const isActive =
                    pathname === item.href ||
                    pathname.startsWith(item.href + "/");
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      className={`flex items-center gap-3 rounded-md px-3 py-3 text-sm font-medium transition-colors ${
                        isActive
                          ? "bg-primary text-primary-foreground"
                          : "text-muted-foreground hover:bg-muted hover:text-foreground"
                      }`}
                    >
                      <Icon className="h-5 w-5" />
                      {item.label}
                    </Link>
                  );
                })}
                <Link
                  href="/member/profile"
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center gap-3 rounded-md px-3 py-3 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <UserCircle className="h-5 w-5" />
                  Profile
                </Link>
              </nav>
            </div>
          )}
        </header>
      </>
    </>
  );
}
