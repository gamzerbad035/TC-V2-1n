"use client";
import { useSignOutConfirmation } from "@/components/shared/use-sign-out-confirmation";

import Link from "next/link";
import Image from "next/image";
import { useRouter, usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  LayoutDashboard,
  FileText,
  Users,
  Wallet,
  LogOut,
  User,
  Building2,
  ChevronDown,
  Bell,
  Menu,
  X,
  FileCheck,
  Banknote,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

interface StaffNavProps {
  staffName: string;
  staffEmail: string;
  staffRole: string;
  organizationName: string;
}

export function StaffNav({
  staffName,
  staffEmail,
  staffRole,
  organizationName,
}: StaffNavProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const { confirmSignOut, signOutDialog } = useSignOutConfirmation();
  const handleLogout = async () => {
    if (!(await confirmSignOut())) return;
    try {
      const response = await fetch("/api/staff/logout", { method: "POST" });
      if (!response.ok) throw Error("Sign out failed");
      toast.success("Logged out successfully");
      router.push("/staff/login");
    } catch (error) {
      toast.error("Failed to logout");
    }
  };

  const getInitials = (name: string) => {
    return name
      .split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2);
  };

  const getRoleDisplayName = (role: string) => {
    switch (role) {
      case "admin":
        return "Administrator";
      case "loan_officer":
        return "Loan Officer";
      case "auditor":
        return "Auditor";
      default:
        return role.replace(/_/g, " ").replace(/\b\w/g, (l) => l.toUpperCase());
    }
  };

  const getNavItems = () => {
    const baseItems = [
      { href: "/staff/dashboard", label: "Dashboard", icon: LayoutDashboard },
    ];

    if (staffRole === "loan_officer") {
      return [
        ...baseItems,
        { href: "/staff/loan-control", label: "Loan Control", icon: Banknote },
        { href: "/staff/members", label: "Members", icon: Users },
        { href: "/staff/transactions", label: "Transactions", icon: Wallet },
      ];
    }

    if (staffRole === "auditor") {
      return [
        ...baseItems,
        { href: "/staff/audit", label: "Audit Logs", icon: FileCheck },
        {
          href: "/staff/transactions",
          label: "Financial Records",
          icon: Wallet,
        },
        { href: "/staff/reports", label: "Compliance Reports", icon: FileText },
      ];
    }

    // Admin has access to everything
    return [
      ...baseItems,
      { href: "/staff/loan-control", label: "Loan Control", icon: Banknote },
      { href: "/staff/members", label: "Members", icon: Users },
      { href: "/staff/transactions", label: "Transactions", icon: Wallet },
      { href: "/staff/audit", label: "Audit Logs", icon: FileCheck },
    ];
  };

  const navItems = getNavItems();
  const isActive = (href: string) => pathname === href;

  return (
    <>
      {signOutDialog}
      <header className="sticky top-0 z-50 bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            {/* Logo & Org Name */}
            <div className="flex items-center gap-4">
              <Link href="/staff/dashboard" className="flex items-center gap-2">
                <Image
                  src="/trustcoop-logo.png"
                  alt="TrustCoop"
                  width={120}
                  height={32}
                />
              </Link>
              <div className="hidden md:flex items-center gap-2 pl-4 border-l border-gray-200">
                <Building2 className="h-4 w-4 text-gray-500" />
                <span className="text-sm font-medium text-gray-700 max-w-[200px] truncate">
                  {organizationName}
                </span>
              </div>
            </div>

            {/* Desktop Navigation */}
            <nav className="hidden md:flex items-center gap-1">
              {navItems.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-lg transition-colors ${
                    isActive(item.href)
                      ? "bg-[#000080]/10 text-[#000080]"
                      : "text-gray-600 hover:text-gray-900 hover:bg-gray-100"
                  }`}
                >
                  <item.icon className="h-4 w-4" />
                  {item.label}
                </Link>
              ))}
            </nav>

            {/* Right side */}
            <div className="flex items-center gap-3">
              {/* Notifications */}
              <Button variant="ghost" size="icon" className="relative">
                <Bell className="h-5 w-5 text-gray-600" />
              </Button>

              {/* User Menu */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    className="flex items-center gap-2 px-2"
                  >
                    <Avatar className="h-8 w-8">
                      <AvatarFallback className="bg-[#000080]/10 text-[#000080] text-xs font-semibold">
                        {getInitials(staffName)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="hidden sm:flex flex-col items-start">
                      <span className="text-sm font-medium text-gray-900 max-w-[120px] truncate">
                        {staffName}
                      </span>
                      <Badge
                        variant="secondary"
                        className="text-xs px-1.5 py-0"
                      >
                        {getRoleDisplayName(staffRole)}
                      </Badge>
                    </div>
                    <ChevronDown className="h-4 w-4 text-gray-500" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuLabel>
                    <div className="flex flex-col">
                      <span className="font-medium">{staffName}</span>
                      <span className="text-xs text-gray-500 font-normal">
                        {staffEmail}
                      </span>
                    </div>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem className="cursor-pointer">
                    <User className="mr-2 h-4 w-4" />
                    Profile
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    className="cursor-pointer text-red-600"
                    onClick={handleLogout}
                  >
                    <LogOut className="mr-2 h-4 w-4" />
                    Logout
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>

              {/* Mobile menu button */}
              <Button
                variant="ghost"
                size="icon"
                className="md:hidden"
                onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              >
                {isMobileMenuOpen ? (
                  <X className="h-5 w-5" />
                ) : (
                  <Menu className="h-5 w-5" />
                )}
              </Button>
            </div>
          </div>

          {/* Mobile Navigation */}
          {isMobileMenuOpen && (
            <div className="md:hidden py-4 border-t border-gray-200">
              <div className="flex items-center gap-2 px-2 py-2 mb-2 bg-gray-50 rounded-lg">
                <Building2 className="h-4 w-4 text-gray-500" />
                <span className="text-sm font-medium text-gray-700">
                  {organizationName}
                </span>
              </div>
              <nav className="flex flex-col gap-1">
                {navItems.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-lg transition-colors ${
                      isActive(item.href)
                        ? "bg-[#000080]/10 text-[#000080]"
                        : "text-gray-600 hover:text-gray-900 hover:bg-gray-100"
                    }`}
                    onClick={() => setIsMobileMenuOpen(false)}
                  >
                    <item.icon className="h-4 w-4" />
                    {item.label}
                  </Link>
                ))}
              </nav>
            </div>
          )}
        </div>
      </header>
    </>
  );
}
