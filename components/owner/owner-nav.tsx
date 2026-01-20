"use client"

import type { User } from "@supabase/supabase-js"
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
  Building2,
  LayoutDashboard,
  LogOut,
  UserIcon,
  CheckSquare,
  PlusCircle,
  Settings,
  Users,
  BarChart3,
  MessageSquare,
  Menu,
  Shield,
  CreditCard,
} from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { useRouter, usePathname } from "next/navigation"
import { Badge } from "@/components/ui/badge"

interface OwnerNavProps {
  user: User
  pendingCount?: number
}

export function OwnerNav({ user, pendingCount = 0 }: OwnerNavProps) {
  const router = useRouter()
  const pathname = usePathname()
  const [mobileOpen, setMobileOpen] = useState(false)

  const handleSignOut = async () => {
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push("/auth/login")
  }

  const navItems = [
    { href: "/auth/super_admin", label: "Overview", icon: LayoutDashboard },
    { href: "/auth/super_admin/subscriptions", label: "Subscriptions", icon: CreditCard, badge: pendingCount },
    { href: "/auth/super_admin/approvals", label: "Approvals", icon: CheckSquare },
    { href: "/auth/super_admin/organizations", label: "Organizations", icon: Building2 },
    { href: "/auth/super_admin/create-cooperative", label: "Create Coop", icon: PlusCircle },
    { href: "/auth/super_admin/staff", label: "Staff", icon: Users },
    { href: "/auth/super_admin/reports", label: "Reports", icon: BarChart3 },
    { href: "/auth/super_admin/broadcasts", label: "Broadcasts", icon: MessageSquare },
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
            className={`flex items-center gap-2 text-sm font-medium transition-colors ${mobile ? "py-2" : ""} ${
              isActive ? "text-[#000080]" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Icon className="h-4 w-4" />
            {item.label}
            {item.badge && item.badge > 0 && (
              <Badge variant="destructive" className="ml-1 h-5 min-w-[20px] px-1">
                {item.badge}
              </Badge>
            )}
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
            <SheetTrigger asChild className="lg:hidden">
              <Button variant="ghost" size="icon">
                <Menu className="h-5 w-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-64">
              <div className="mb-6">
                <Image src="/trustcoop-logo.png" alt="TrustCoop" width={120} height={32} />
              </div>
              <nav className="flex flex-col gap-2">
                <NavLinks mobile />
              </nav>
            </SheetContent>
          </Sheet>

          <Link href="/auth/super_admin" className="hidden lg:block">
            <Image src="/trustcoop-logo.png" alt="TrustCoop" width={120} height={32} />
          </Link>
          <nav className="hidden items-center gap-6 lg:flex">
            <NavLinks />
          </nav>
        </div>

        <div className="flex items-center gap-4">
          <div className="hidden text-right md:block">
            <p className="flex items-center gap-1 text-sm font-medium text-foreground">
              <Shield className="h-3 w-3 text-[#000080]" />
              Super Admin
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
              <DropdownMenuLabel>Super Admin</DropdownMenuLabel>
              <DropdownMenuLabel className="font-normal text-muted-foreground">{user.email}</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link href="/auth/super_admin/settings">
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
