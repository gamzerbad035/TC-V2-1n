"use client";
import { queueAuthNotice } from "@/lib/auth-feedback";
import { toast } from "sonner";
import { useSignOutConfirmation } from "@/components/shared/use-sign-out-confirmation";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Building2, User, LogOut } from "lucide-react";

interface DashboardHeaderProps {
  userName: string;
  userEmail: string;
  role: string;
  cooperativeName?: string;
  dashboardType: string;
}

export function DashboardHeader({
  userName,
  userEmail,
  role,
  cooperativeName,
  dashboardType,
}: DashboardHeaderProps) {
  const { confirmSignOut, signOutDialog } = useSignOutConfirmation();
  const handleLogout = async () => {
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

  const getRoleBadgeColor = () => {
    if (role.includes("admin")) return "default";
    if (role.includes("loan")) return "secondary";
    if (role.includes("audit")) return "outline";
    return "secondary";
  };

  return (
    <>
      {signOutDialog}
      <header className="sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="container flex h-16 items-center justify-between px-4">
          <div className="flex items-center gap-4">
            <div>
              <h1 className="text-lg font-semibold">{dashboardType}</h1>
              {cooperativeName && (
                <p className="text-xs text-muted-foreground flex items-center gap-1">
                  <Building2 className="h-3 w-3" />
                  {cooperativeName}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-4">
            <Badge
              variant={getRoleBadgeColor()}
              className="hidden md:inline-flex"
            >
              {role.replace(/_/g, " ").toUpperCase()}
            </Badge>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  className="relative h-10 w-10 rounded-full"
                >
                  <Avatar className="h-10 w-10">
                    <AvatarFallback>
                      {userName
                        .split(" ")
                        .map((n) => n[0])
                        .join("")
                        .toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-56" align="end">
                <DropdownMenuLabel>
                  <div className="flex flex-col space-y-1">
                    <p className="text-sm font-medium leading-none">
                      {userName}
                    </p>
                    <p className="text-xs leading-none text-muted-foreground">
                      {userEmail}
                    </p>
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem className="cursor-pointer">
                  <User className="mr-2 h-4 w-4" />
                  Profile
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={handleLogout}
                  className="cursor-pointer text-destructive"
                >
                  <LogOut className="mr-2 h-4 w-4" />
                  Logout
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>
    </>
  );
}
