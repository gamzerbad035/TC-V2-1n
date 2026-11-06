"use client";

import Link from "@/components/shared/portal-link";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  Briefcase,
  Building2,
  ChevronDown,
  Menu,
  UserRound,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { Logo } from "./logo";

const navLinks = [
  { label: "Features", href: "/#features" },
  { label: "How It Works", href: "/#how-it-works" },
  { label: "Pricing", href: "/#pricing" },
  { label: "FAQ", href: "/#faq" },
  { label: "Contact", href: "/contact" },
];

const portals = [
  {
    label: "Cooperative Admin",
    description: "Manage your cooperative",
    href: "/auth/login",
    icon: Building2,
  },
  {
    label: "Member Portal",
    description: "Savings, loans and wallet",
    href: "/member/login",
    icon: UserRound,
  },
  {
    label: "Staff Portal",
    description: "Loan officers and auditors",
    href: "/staff/login",
    icon: Briefcase,
  },
];

type HeaderAccount = { label: string; href: string } | null;
export function SiteHeader({
  initialAccount,
}: { initialAccount?: HeaderAccount } = {}) {
  const [account, setAccount] = useState<HeaderAccount>(initialAccount ?? null);
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let active = true;
    const refresh = async () => {
      try {
        const response = await fetch("/api/account/session", {
          cache: "no-store",
        });
        if (response.ok) {
          const data = await response.json();
          if (active) setAccount(data.account);
        }
      } catch {
        /* Preserve the last verified state during a network outage. */
      }
    };
    void refresh();
    window.addEventListener("focus", refresh);
    window.addEventListener("pageshow", refresh);
    return () => {
      active = false;
      window.removeEventListener("focus", refresh);
      window.removeEventListener("pageshow", refresh);
    };
  }, []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <>
      <div className="bg-primary text-primary-foreground">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center text-center gap-x-3 gap-y-1 px-4 py-2 text-xs sm:text-sm">
          <span>Try TrustCoop free for 7 days. No payment required.</span>
          <Link
            href={account?.href || "/auth/register-org?plan=trial"}
            className="inline-flex items-center gap-1 font-medium text-brand-gold hover:underline"
          >
            {account ? "Open account" : "Start free trial"}
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>

      <header
        className={cn(
          "sticky top-0 z-50 w-full border-b transition-all duration-200",
          scrolled
            ? "border-border bg-background/90 shadow-sm backdrop-blur-md"
            : "border-transparent bg-background",
        )}
      >
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <Link href="/" aria-label="TrustCoop home" className="shrink-0">
            <Logo />
          </Link>

          <nav
            aria-label="Primary"
            className="hidden items-center gap-1 xl:flex"
          >
            {navLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="rounded-md px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
              >
                {link.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <div className="hidden items-center gap-2 xl:flex">
              {!account && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" className="gap-1.5 font-medium">
                      Sign in
                      <ChevronDown
                        className="size-4 opacity-60"
                        aria-hidden="true"
                      />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-72 p-2">
                    <DropdownMenuLabel className="px-2 pb-1 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                      Choose your portal
                    </DropdownMenuLabel>
                    {portals.map((portal) => (
                      <DropdownMenuItem
                        key={portal.href}
                        asChild
                        className="cursor-pointer rounded-md p-2"
                      >
                        <Link
                          href={portal.href}
                          className="flex items-center gap-3"
                        >
                          <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-accent text-primary">
                            <portal.icon
                              className="size-4"
                              aria-hidden="true"
                            />
                          </span>
                          <span className="flex flex-col">
                            <span className="text-sm font-medium text-foreground">
                              {portal.label}
                            </span>
                            <span className="text-xs text-muted-foreground">
                              {portal.description}
                            </span>
                          </span>
                        </Link>
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
              <Button asChild>
                <Link href={account?.href || "/auth/register-org"}>
                  {account ? "Account" : "Get Started"}
                </Link>
              </Button>
            </div>

            <Button
              asChild
              size="sm"
              className="hidden sm:inline-flex xl:hidden"
            >
              <Link href={account?.href || "/auth/register-org"}>
                {account ? "Account" : "Get Started"}
              </Link>
            </Button>

            <Sheet open={open} onOpenChange={setOpen}>
              <SheetTrigger asChild>
                <Button
                  variant="outline"
                  size="icon"
                  className="xl:hidden"
                  aria-label="Open menu"
                >
                  <Menu className="size-5" aria-hidden="true" />
                </Button>
              </SheetTrigger>
              <SheetContent
                side="right"
                className="flex w-[88%] max-w-sm flex-col gap-0 overflow-y-auto p-0"
              >
                <SheetHeader className="border-b border-border p-5 text-left">
                  <SheetTitle>
                    <Logo />
                  </SheetTitle>
                  <SheetDescription className="sr-only">
                    Site navigation and portal sign in links
                  </SheetDescription>
                </SheetHeader>

                <nav aria-label="Mobile" className="flex flex-col p-3">
                  {navLinks.map((link) => (
                    <SheetClose asChild key={link.href}>
                      <Link
                        href={link.href}
                        className="rounded-md px-3 py-3 text-base font-medium text-foreground transition-colors hover:bg-accent"
                      >
                        {link.label}
                      </Link>
                    </SheetClose>
                  ))}
                </nav>

                {!account && (
                  <div className="border-t border-border p-5">
                    <p className="mb-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                      Sign in
                    </p>
                    <ul className="flex flex-col gap-1">
                      {portals.map((portal) => (
                        <li key={portal.href}>
                          <SheetClose asChild>
                            <Link
                              href={portal.href}
                              className="flex items-center gap-3 rounded-md p-2 transition-colors hover:bg-accent"
                            >
                              <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-accent text-primary">
                                <portal.icon
                                  className="size-4"
                                  aria-hidden="true"
                                />
                              </span>
                              <span className="flex flex-col">
                                <span className="text-sm font-medium text-foreground">
                                  {portal.label}
                                </span>
                                <span className="text-xs text-muted-foreground">
                                  {portal.description}
                                </span>
                              </span>
                            </Link>
                          </SheetClose>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="mt-auto border-t border-border p-5">
                  <SheetClose asChild>
                    <Button asChild size="lg" className="w-full">
                      <Link href={account?.href || "/auth/register-org"}>
                        {account ? "Account" : "Get Started"}
                      </Link>
                    </Button>
                  </SheetClose>
                </div>
              </SheetContent>
            </Sheet>
          </div>
        </div>
      </header>
    </>
  );
}
