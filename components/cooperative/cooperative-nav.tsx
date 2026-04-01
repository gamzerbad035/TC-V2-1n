"use client"

import type { User } from "@supabase/supabase-js"
import type { Organization } from "@/lib/types"
import Link from "next/link"
import Image from "next/image"
import { useState, useMemo } from "react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet"
import {
  LayoutDashboard,
  LogOut,
  Settings,
  Users,
  Menu,
  FileText,
  Wallet,
  MessageSquare,
  UserCog,
  Activity,
  CreditCard,
  PiggyBank,
  Lock,
  ArrowUpFromLine,
  UserCheck,
} from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { useRouter, usePathname } from "next/navigation"
import { Badge } from "@/components/ui/badge"
import { SUBSCRIPTION_PLANS, type SubscriptionPlan } from "@/lib/utils/subscription"

interface CooperativeNavProps {
  user?: User
  organization?: Organization
  pendingCount?: number
  organizationName?: string // For backward compatibility with audit-logs page
}

export function CooperativeNav({ user, organization, pendingCount = 0, organizationName }: CooperativeNavProps) {
  const router = useRouter()
  const pathname = usePathname()
  const [mobileOpen, setMobileOpen] = useState(false)

  const handleSignOut = async () => {
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push("/auth/login")
  }

  // Determine subscription tier for access control
  const subscriptionPlan = organization?.subscription_plan as SubscriptionPlan || "trial"
  const planConfig = SUBSCRIPTION_PLANS[subscriptionPlan]
  const tier = planConfig?.tier || "trial"
  
  // Check feature access based on subscription tier
  const hasRoleBasedAccess = tier === "standard" || tier === "premium"
  const hasSMSAccess = tier === "standard" || tier === "premium"
  const hasAdvancedReporting = tier === "standard" || tier === "premium"
  const hasAuditLogs = tier === "standard" || tier === "premium"

  // Build navigation items based on subscription access
  const navItems = useMemo(() => {
    const items = [
      { href: "/auth/cooperative/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { href: "/auth/cooperative/members", label: "Members", icon: Users, badge: pendingCount },
      { href: "/auth/cooperative/wallet", label: "Wallet", icon: Wallet },
      { href: "/auth/cooperative/loan-types", label: "Products", icon: CreditCard },
      { href: "/auth/cooperative/savings-programs", label: "Savings", icon: PiggyBank },
      { href: "/auth/cooperative/enrollments", label: "Enrollments", icon: UserCheck },
      { href: "/auth/cooperative/withdrawal-requests", label: "Withdrawals", icon: ArrowUpFromLine },
    ]

    // Add Staff menu for Standard and Premium plans
    if (hasRoleBasedAccess) {
      items.push({ href: "/auth/cooperative/staff", label: "Staff", icon: UserCog })
    }

    // Add Reports menu for Standard and Premium plans
    if (hasAdvancedReporting) {
      items.push({ href: "/auth/cooperative/reports", label: "Reports", icon: FileText })
    }

    // Add SMS menu for Standard and Premium plans
    if (hasSMSAccess) {
      items.push({ href: "/auth/cooperative/sms", label: "SMS", icon: MessageSquare })
    }

    // Always add Settings at the end
    items.push({ href: "/auth/cooperative/settings", label: "Settings", icon: Settings })

    return items
  }, [pendingCount, hasRoleBasedAccess, hasAdvancedReporting, hasSMSAccess])

  const isActive = (href: string) => pathname === href

  // Get display name (support backward compatibility with organizationName prop)
  const displayName = organization?.name || organizationName || "Cooperative"
  const cooperativeId = organization?.cooperative_id || ""
  const userEmail = user?.email || ""

  return (
    <header className="sticky top-0 z-50 border-b bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/60">
      <div className="container mx-auto flex h-16 items-center justify-between px-4">
        {/* Left section */}
        <div className="flex items-center gap-6">
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild className="lg:hidden">
              <Button variant="ghost" size="icon" className="hover:bg-gray-100">
                <Menu className="h-5 w-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-72 p-0">
              <div className="border-b p-6">
                <Image src="/trustcoop-logo.png" alt="TrustCoop" width={120} height={32} />
              </div>
              <div className="border-b bg-gradient-to-r from-emerald-50 to-teal-50 p-4">
                <p className="text-xs font-medium text-emerald-600">COOPERATIVE</p>
                <p className="mt-1 truncate font-semibold text-gray-900">{displayName}</p>
                {cooperativeId && <p className="text-xs font-mono text-gray-500">{cooperativeId}</p>}
                {!hasRoleBasedAccess && (
                  <Badge variant="outline" className="mt-2 text-xs">
                    <Lock className="mr-1 h-3 w-3" />
                    {planConfig?.name || "Trial"}
                  </Badge>
                )}
              </div>
              <nav className="flex flex-col gap-1 p-4">
                {navItems.map((item) => {
                  const Icon = item.icon
                  const active = isActive(item.href)
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all ${
                        active ? "bg-emerald-50 text-emerald-700" : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      {item.label}
                      {item.badge && item.badge > 0 && (
                        <Badge variant="destructive" className="ml-auto h-5 min-w-[20px] px-1.5 text-xs">
                          {item.badge}
                        </Badge>
                      )}
                    </Link>
                  )
                })}
              </nav>
            </SheetContent>
          </Sheet>

          <Link href="/auth/cooperative/dashboard" className="hidden lg:block">
            <Image src="/trustcoop-logo.png" alt="TrustCoop" width={110} height={30} priority />
          </Link>

          <nav className="hidden items-center gap-1 lg:flex">
            {navItems.map((item) => {
              const Icon = item.icon
              const active = isActive(item.href)
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-all ${
                    active ? "bg-emerald-50 text-emerald-700" : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                  {item.badge && item.badge > 0 && (
                    <Badge variant="destructive" className="ml-1 h-5 min-w-[20px] px-1 text-xs">
                      {item.badge}
                    </Badge>
                  )}
                </Link>
              )
            })}
          </nav>
        </div>

        {/* Right section */}
        <div className="flex items-center gap-3">
          <div className="hidden text-right md:block">
            <p className="truncate text-sm font-medium text-gray-900">{displayName}</p>
            {userEmail && <p className="text-xs text-gray-500">{userEmail}</p>}
          </div>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                className="h-9 w-9 rounded-full border-gray-200 bg-gradient-to-br from-emerald-50 to-teal-50 p-0 hover:from-emerald-100 hover:to-teal-100"
              >
                <span className="text-sm font-semibold text-emerald-700">
                  {displayName.substring(0, 2).toUpperCase()}
                </span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel className="font-normal">
                <div className="flex flex-col space-y-1">
                  <p className="text-sm font-medium text-gray-900">{displayName}</p>
                  {userEmail && <p className="truncate text-xs text-gray-500">{userEmail}</p>}
                  {cooperativeId && <p className="text-xs font-mono text-gray-400">{cooperativeId}</p>}
                </div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link href="/auth/cooperative/settings">
                  <Settings className="mr-2 h-4 w-4" />
                  Settings
                </Link>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={handleSignOut} className="text-red-600 focus:text-red-600">
                <LogOut className="mr-2 h-4 w-4" />
                Sign Out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  )
}
