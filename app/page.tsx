import Link from "next/link"
import Image from "next/image"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { CheckCircle2, Users, TrendingUp, Shield, Database, Globe } from "lucide-react"

export default function HomePage() {
  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b border-border bg-card">
        <div className="container mx-auto flex items-center justify-between px-4 py-4">
          <div className="flex items-center gap-3">
            <Image src="/trustcoop-logo.png" alt="TrustCoop Logo" width={150} height={40} />
          </div>
          <nav className="hidden items-center gap-6 md:flex">
            <Link href="/contact" className="text-sm text-muted-foreground hover:text-primary">
              Contact
            </Link>
            <Link href="/member" className="text-sm text-muted-foreground hover:text-primary">
              Member Portal
            </Link>
            <Link href="/auth/login">
              <Button variant="ghost">Login</Button>
            </Link>
            <Link href="/auth/register-org">
              <Button>Get Started</Button>
            </Link>
          </nav>
          {/* Mobile nav */}
          <nav className="flex items-center gap-2 md:hidden">
            <Link href="/auth/login">
              <Button variant="ghost" size="sm">
                Login
              </Button>
            </Link>
            <Link href="/auth/register-org">
              <Button size="sm">Get Started</Button>
            </Link>
          </nav>
        </div>
      </header>

      {/* Hero Section */}
      <section className="container mx-auto px-4 py-16 text-center lg:py-24">
        <h1 className="text-balance text-4xl font-bold tracking-tight text-foreground lg:text-6xl">
          Digital Cooperative Management
          <br />
          <span className="text-primary">Made Simple</span>
        </h1>
        <p className="mx-auto mt-6 max-w-2xl text-pretty text-lg text-muted-foreground lg:text-xl">
          TrustCoop digitizes and simplifies cooperative operations for Nigerian staff multipurpose cooperative
          societies. Improve efficiency, transparency, and compliance.
        </p>
        <div className="mt-8 flex flex-col items-center justify-center gap-4 sm:flex-row">
          <Link href="/auth/register-org">
            <Button size="lg" className="min-w-[200px]">
              Start Free Trial
            </Button>
          </Link>
          <Link href="/auth/login">
            <Button size="lg" variant="outline" className="min-w-[200px] bg-transparent">
              Login to Dashboard
            </Button>
          </Link>
        </div>
      </section>

      {/* Features Section */}
      <section className="border-t border-border bg-muted/50 py-16">
        <div className="container mx-auto px-4">
          <h2 className="text-balance text-center text-3xl font-bold text-foreground lg:text-4xl">
            Everything Your Cooperative Needs
          </h2>
          <div className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            <Card>
              <CardHeader>
                <Users className="h-10 w-10 text-primary" />
                <CardTitle>Member Management</CardTitle>
                <CardDescription>
                  Register, approve, and manage all cooperative members with detailed profiles and status tracking
                </CardDescription>
              </CardHeader>
            </Card>

            <Card>
              <CardHeader>
                <TrendingUp className="h-10 w-10 text-primary" />
                <CardTitle>Savings & Contributions</CardTitle>
                <CardDescription>
                  Track monthly contributions, special savings, and share purchases with automated balance calculations
                </CardDescription>
              </CardHeader>
            </Card>

            <Card>
              <CardHeader>
                <Database className="h-10 w-10 text-primary" />
                <CardTitle>Loan Management</CardTitle>
                <CardDescription>
                  Process loan applications, manage approvals, track repayments, and generate schedules automatically
                </CardDescription>
              </CardHeader>
            </Card>

            <Card>
              <CardHeader>
                <Shield className="h-10 w-10 text-primary" />
                <CardTitle>Secure & Compliant</CardTitle>
                <CardDescription>
                  Bank-grade security with no wallet integration or fund custody. Fully compliant with Nigerian
                  regulations
                </CardDescription>
              </CardHeader>
            </Card>

            <Card>
              <CardHeader>
                <Globe className="h-10 w-10 text-primary" />
                <CardTitle>Offline Mode</CardTitle>
                <CardDescription>
                  Work without internet and automatically sync data when connection is restored
                </CardDescription>
              </CardHeader>
            </Card>

            <Card>
              <CardHeader>
                <CheckCircle2 className="h-10 w-10 text-primary" />
                <CardTitle>Multi-Tenant</CardTitle>
                <CardDescription>
                  Each cooperative has isolated, secure data with role-based access control
                </CardDescription>
              </CardHeader>
            </Card>
          </div>
        </div>
      </section>

      {/* Pricing Section */}
      <section className="container mx-auto px-4 py-16">
        <h2 className="text-balance text-center text-3xl font-bold text-foreground lg:text-4xl">
          Simple, Transparent Pricing
        </h2>
        <p className="mx-auto mt-4 max-w-2xl text-center text-muted-foreground">
          One plan, unlimited possibilities for your cooperative
        </p>
        <div className="mt-12 flex justify-center">
          <Card className="w-full max-w-md border-primary shadow-lg">
            <CardHeader className="text-center">
              <div className="mb-2 inline-block rounded-full bg-primary px-3 py-1 text-xs font-medium text-primary-foreground">
                Annual Subscription
              </div>
              <CardTitle className="text-2xl">TrustCoop Annual Plan</CardTitle>
              <CardDescription className="text-4xl font-bold text-foreground">
                ₦3,000,000
                <span className="text-base font-normal text-muted-foreground">/year</span>
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ul className="space-y-3 text-sm">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-primary" />
                  Unlimited members
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-primary" />
                  Full loan management system
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-primary" />
                  Savings & contributions tracking
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-primary" />
                  Member & staff management
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-primary" />
                  Offline mode support
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-primary" />
                  Advanced reporting & analytics
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-primary" />
                  SMS & email notifications
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-primary" />
                  Dedicated support
                </li>
              </ul>
              <div className="mt-6">
                <Link href="/auth/register-org">
                  <Button className="w-full" size="lg">
                    Get Started Today
                  </Button>
                </Link>
              </div>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border bg-card py-12">
        <div className="container mx-auto px-4">
          <div className="grid gap-8 md:grid-cols-4">
            <div>
              <Image src="/trustcoop-logo.png" alt="TrustCoop Logo" width={120} height={32} />
              <p className="mt-4 text-sm text-muted-foreground">
                Digital cooperative management for Nigerian staff multipurpose cooperative societies.
              </p>
            </div>
            <div>
              <h3 className="font-semibold text-foreground">Quick Links</h3>
              <ul className="mt-4 space-y-2 text-sm">
                <li>
                  <Link href="/" className="text-muted-foreground hover:text-primary">
                    Home
                  </Link>
                </li>
                <li>
                  <Link href="/auth/register-org" className="text-muted-foreground hover:text-primary">
                    Get Started
                  </Link>
                </li>
                <li>
                  <Link href="/auth/login" className="text-muted-foreground hover:text-primary">
                    Login
                  </Link>
                </li>
                <li>
                  <Link href="/member" className="text-muted-foreground hover:text-primary">
                    Member Portal
                  </Link>
                </li>
              </ul>
            </div>
            <div>
              <h3 className="font-semibold text-foreground">Legal</h3>
              <ul className="mt-4 space-y-2 text-sm">
                <li>
                  <Link href="/terms" className="text-muted-foreground hover:text-primary">
                    Terms of Service
                  </Link>
                </li>
                <li>
                  <Link href="/privacy" className="text-muted-foreground hover:text-primary">
                    Privacy Policy
                  </Link>
                </li>
                <li>
                  <Link href="/contact" className="text-muted-foreground hover:text-primary">
                    Contact Us
                  </Link>
                </li>
              </ul>
            </div>
            <div>
              <h3 className="font-semibold text-foreground">Contact</h3>
              <ul className="mt-4 space-y-2 text-sm text-muted-foreground">
                <li>support@trustcoopapp.com</li>
                <li>Lagos, Nigeria</li>
              </ul>
            </div>
          </div>
          <div className="mt-8 border-t border-border pt-8 text-center text-sm text-muted-foreground">
            <p>© 2025 TrustCoop. All rights reserved.</p>
          </div>
        </div>
      </footer>
    </div>
  )
}
