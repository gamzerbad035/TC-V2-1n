"use client"

import type { User } from "@supabase/supabase-js"
import type { Organization } from "@/lib/types"
import Link from "next/link"
import Image from "next/image"
import { useState } from "react"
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
  Users,
  TrendingUp,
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
} from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { useRouter, usePathname } from "next/navigation"

interface OrgNavProps {
  user: User
  organization: Organization
}

export function OrgNav({ user, organization }: OrgNavProps) {
  const router = useRouter()
  const pathname = usePathname()
  const [mobileOpen, setMobileOpen] = useState(false)

  const handleSignOut = async () => {
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push("/auth/login")
  }

  const navItems = [
    { href: "/auth/cooperative", label: "Dashboard", icon: LayoutDashboard },
    { href: "/auth/cooperative/members", label: "Members", icon: Users },
    { href: "/auth/cooperative/deposits", label: "Deposits", icon: ArrowDownLeft },
    { href: "/auth/cooperative/wallet", label: "Wallet", icon: Wallet },
    { href: "/auth/cooperative/loans", label: "Loans", icon: TrendingUp },
    { href: "/auth/cooperative/loan-types", label: "Products & Services", icon: Package },
    { href: "/auth/cooperative/applications", label: "Applications", icon: ClipboardList },
    { href: "/auth/cooperative/sms", label: "Send SMS", icon: MessageSquare },
    { href: "/auth/cooperative/reports", label: "Reports", icon: BarChart3 },
    { href: "/auth/cooperative/staff", label: "Staff", icon: UserCog },
    { href: "/auth/cooperative/staff-monitoring", label: "Staff Activity", icon: Activity },
    { href: "/auth/cooperative/subscription", label: "Subscription", icon: CreditCard },
  ]

  const NavLinks = ({ mobile = false }: { mobile?: boolean }) => (
    <>
      {navItems.map((item) => {
        const Icon = item.icon
        const isActive = pathname === item.href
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
        )
      })}
    </>
  )

  return (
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
                <Image src="/trustcoop-logo.png" alt="TrustCoop Logo" width={120} height={32} />
              </div>
              <nav className="flex flex-col gap-2">
                <NavLinks mobile />
              </nav>
            </SheetContent>
          </Sheet>

          <Link href="/auth/cooperative" className="hidden xl:block">
            <Image src="/trustcoop-logo.png" alt="TrustCoop Logo" width={120} height={32} />
          </Link>
          <nav className="hidden items-center gap-3 2xl:gap-5 xl:flex">
            <NavLinks />
          </nav>
        </div>

        <div className="flex items-center gap-4">
          <div className="hidden text-right md:block">
            <p className="text-sm font-medium text-foreground">{organization.name}</p>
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
              <DropdownMenuLabel className="font-normal text-muted-foreground">{user.email}</DropdownMenuLabel>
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
  )
}
