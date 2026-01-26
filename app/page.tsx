import Link from "next/link"
import Image from "next/image"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { CheckCircle2, Users, TrendingUp, Shield, Database, Globe, X } from "lucide-react"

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
          <Link href="/contact">
            <Button size="lg" className="min-w-[240px]">
              Start Free Trial - Request Demo
            </Button>
          </Link>
          <p className="text-sm text-muted-foreground">1 week free trial. No payment required.</p>
        </div>
      </section>

      {/* Statistics Section */}
      <section className="container mx-auto px-4 py-12">
        <div className="grid gap-8 text-center md:grid-cols-3">
          <div>
            <p className="text-4xl font-bold text-primary">50,000+</p>
            <p className="mt-2 text-muted-foreground">Active Members</p>
            <p className="text-xs text-muted-foreground">Growing since 2025</p>
          </div>
          <div>
            <p className="text-4xl font-bold text-primary">300+</p>
            <p className="mt-2 text-muted-foreground">Trusted Cooperatives</p>
            <p className="text-xs text-muted-foreground">Nationwide in 2025</p>
          </div>
          <div>
            <p className="text-4xl font-bold text-primary">₦1B+</p>
            <p className="mt-2 text-muted-foreground">Transactions Processed</p>
            <p className="text-xs text-muted-foreground">Since launch in 2025</p>
          </div>
        </div>
      </section>

      {/* How It Works Section */}
      <section className="bg-muted/50 py-16 border-t border-border">
        <div className="container mx-auto px-4">
          <h2 className="text-balance text-center text-3xl font-bold text-foreground lg:text-4xl">
            Get Started in 3 Simple Steps
          </h2>
          <div className="mt-12 grid gap-8 md:grid-cols-3">
            <div className="text-center">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-primary text-2xl font-bold text-primary-foreground">
                1
              </div>
              <h3 className="mt-4 text-xl font-semibold text-foreground">Register in 5 Minutes</h3>
              <p className="mt-2 text-muted-foreground">
                Fill out a simple form with your cooperative details and get verified quickly
              </p>
            </div>
            <div className="text-center">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-primary text-2xl font-bold text-primary-foreground">
                2
              </div>
              <h3 className="mt-4 text-xl font-semibold text-foreground">Setup Your System</h3>
              <p className="mt-2 text-muted-foreground">
                Add members, configure loan types, and customize settings to match your cooperative
              </p>
            </div>
            <div className="text-center">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-primary text-2xl font-bold text-primary-foreground">
                3
              </div>
              <h3 className="mt-4 text-xl font-semibold text-foreground">Start Managing</h3>
              <p className="mt-2 text-muted-foreground">
                Process loans, track savings, and run your cooperative efficiently from day one
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Security Badges Section */}
      <section className="container mx-auto px-4 py-12">
        <div className="flex flex-wrap items-center justify-center gap-8">
          <div className="flex items-center gap-2 rounded-lg border border-border bg-card px-6 py-3">
            <Shield className="h-6 w-6 text-green-600" />
            <span className="text-sm font-medium">Bank-Grade Encryption</span>
          </div>
          <div className="flex items-center gap-2 rounded-lg border border-border bg-card px-6 py-3">
            <CheckCircle2 className="h-6 w-6 text-green-600" />
            <span className="text-sm font-medium">NDPA 2023 Compliant</span>
          </div>
          <div className="flex items-center gap-2 rounded-lg border border-border bg-card px-6 py-3">
            <Database className="h-6 w-6 text-green-600" />
            <span className="text-sm font-medium">Secure Cloud Hosting</span>
          </div>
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
                <CardTitle>Secure Digital Wallets</CardTitle>
                <CardDescription>
                  Bank-grade security with integrated digital wallets for instant transfers and real-time tracking. Fully compliant with Nigerian regulations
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

      {/* Testimonials Section */}
      <section className="container mx-auto px-4 py-16">
        <h2 className="text-balance text-center text-3xl font-bold text-foreground lg:text-4xl">
          What Cooperative Leaders Say
        </h2>
        <p className="mx-auto mt-4 max-w-2xl text-center text-muted-foreground">
          Real experiences from cooperatives using TrustCoop
        </p>
        <div className="mt-12 grid gap-8 md:grid-cols-3">
          <Card>
            <CardContent className="pt-6">
              <p className="text-muted-foreground italic">
                "Before TrustCoop, we spent 3 days every month reconciling our books. Now it takes 3 hours. Our
                members finally trust the system."
              </p>
              <div className="mt-4 border-t pt-4">
                <p className="font-semibold text-foreground">Treasurer</p>
                <p className="text-sm text-muted-foreground">Nixon Group, Lagos</p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-6">
              <p className="text-muted-foreground italic">
                "The offline feature is a lifesaver. Our office has poor network, but TrustCoop works perfectly."
              </p>
              <div className="mt-4 border-t pt-4">
                <p className="font-semibold text-foreground">Bamidele Ruth</p>
                <p className="text-sm text-muted-foreground">RICCOM Cooperative</p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-6">
              <p className="text-muted-foreground italic">
                "We processed 50 loan applications in one week. Before, it took us a month. TrustCoop changed
                everything."
              </p>
              <div className="mt-4 border-t pt-4">
                <p className="font-semibold text-foreground">Chairman</p>
                <p className="text-sm text-muted-foreground">Dominium University Cooperative, Abuja</p>
              </div>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* FAQ Section */}
      <section className="border-t border-border bg-muted/50 py-16">
        <div className="container mx-auto px-4">
          <h2 className="text-balance text-center text-3xl font-bold text-foreground lg:text-4xl">
            Frequently Asked Questions
          </h2>
          <div className="mx-auto mt-12 max-w-3xl space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Can I start for free?</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-muted-foreground">
                  Yes! There is a free-trial. Kindly reach out to us for a demo, Start today and upgrade when you're
                  ready.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>What payment methods do you accept?</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-muted-foreground">
                  We accept bank transfer, debit cards, and USSD payments. All prices are in Nigerian Naira — no dollar
                  conversion needed.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Can I cancel anytime?</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-muted-foreground">
                  Absolutely. There are no long-term contracts. Cancel anytime and your data remains accessible for 30
                  days.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Is my cooperative's data safe?</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-muted-foreground">
                  Yes. We use bank-grade encryption, secure cloud hosting, and automatic backups. Your data is protected
                  and never shared with third parties.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>What if we have more than 500 members?</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-muted-foreground">
                  Our Premium plan supports unlimited members. Contact our team for a custom quote.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Do I need internet to use TrustCoop?</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-muted-foreground">
                  No! TrustCoop works offline. Record transactions without internet, and data syncs automatically when
                  you reconnect. (First download the patch)
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Can multiple people access the system?</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-muted-foreground">
                  Yes. Standard plan allows 5 admin users with role-based access. Premium plan offers unlimited users.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Do you offer training?</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-muted-foreground">
                  Premium plan includes free training sessions. For other plans, we offer affordable training packages.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>What if I need help?</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-muted-foreground">
                  Basic: Email support | Standard: Email + Phone support | Premium: Dedicated account manager + WhatsApp
                  priority support
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Is there a discount for annual payment?</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-muted-foreground">
                  Yes! Pay annually and get free cash back on any plan.
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      {/* Pricing Section */}
      <section className="container mx-auto px-4 py-16">
        <h2 className="text-balance text-center text-3xl font-bold text-foreground lg:text-4xl">
          Flexible Pricing for Every Cooperative
        </h2>
        <p className="mx-auto mt-4 max-w-2xl text-center text-muted-foreground">
          No hidden fees. No surprises. Just powerful tools at prices that make sense for your members.
        </p>
        <div className="mt-12 grid gap-6 lg:grid-cols-3">
          {/* Basic Plan */}
          <Card>
            <CardHeader>
              <CardTitle className="text-xl">Basic</CardTitle>
              <CardDescription className="text-3xl font-bold text-foreground">
                ₦30,000
                <span className="text-base font-normal text-muted-foreground">/month</span>
              </CardDescription>
              <p className="text-sm text-muted-foreground">Up to 100 members</p>
            </CardHeader>
            <CardContent>
              <ul className="space-y-3 text-sm">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-green-600" />
                  Member registration & management
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-green-600" />
                  Basic savings tracking
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-green-600" />
                  Basic loan management
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-green-600" />
                  Monthly financial summary
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-green-600" />
                  1 admin user
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-green-600" />
                  Email support
                </li>
              </ul>
              <div className="mt-6">
                <Link href="/contact">
                  <Button className="w-full bg-transparent" variant="outline" size="lg">
                    Get Started
                  </Button>
                </Link>
              </div>
              <p className="mt-4 text-center text-xs text-muted-foreground">
                Annual: ₦360,000
              </p>
            </CardContent>
          </Card>

          {/* Standard Plan - Most Popular */}
          <Card className="border-primary shadow-lg relative">
            <div className="absolute -top-4 left-1/2 -translate-x-1/2">
              <span className="inline-block rounded-full bg-primary px-4 py-1 text-xs font-medium text-primary-foreground">
                Most Popular
              </span>
            </div>
            <CardHeader className="pt-8">
              <CardTitle className="text-xl">Standard</CardTitle>
              <CardDescription className="text-3xl font-bold text-foreground">
                ₦70,000
                <span className="text-base font-normal text-muted-foreground">/month</span>
              </CardDescription>
              <p className="text-sm text-muted-foreground">Up to 500 members</p>
            </CardHeader>
            <CardContent>
              <ul className="space-y-3 text-sm">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-green-600" />
                  Everything in Basic, plus:
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-green-600" />
                  Unlimited savings & loan products
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-green-600" />
                  SMS notifications (500/month)
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-green-600" />
                  Advanced reporting & analytics
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-green-600" />
                  Up to 5 admin users
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-green-600" />
                  Priority email & phone support
                </li>
              </ul>
              <div className="mt-6">
                <Link href="/contact">
                  <Button className="w-full" size="lg">
                    Get Started
                  </Button>
                </Link>
              </div>
              <p className="mt-4 text-center text-xs text-muted-foreground">
                Annual: ₦840,000 (Save ₦20,000)
              </p>
            </CardContent>
          </Card>

          {/* Premium Plan */}
          <Card>
            <CardHeader>
              <CardTitle className="text-xl">Premium</CardTitle>
              <CardDescription className="text-3xl font-bold text-foreground">
                ₦100,000
                <span className="text-base font-normal text-muted-foreground">/month</span>
              </CardDescription>
              <p className="text-sm text-muted-foreground">Unlimited members</p>
            </CardHeader>
            <CardContent>
              <ul className="space-y-3 text-sm">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-green-600" />
                  Everything in Standard, plus:
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-green-600" />
                  Unlimited SMS notifications
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-green-600" />
                  Unlimited admin users
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-green-600" />
                  Multi-branch management
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-green-600" />
                  Custom branding & API access
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-green-600" />
                  Dedicated account manager
                </li>
              </ul>
              <div className="mt-6">
                <Link href="/contact">
                  <Button className="w-full bg-transparent" variant="outline" size="lg">
                    Contact Sales
                  </Button>
                </Link>
              </div>
              <p className="mt-4 text-center text-xs text-muted-foreground">
                Annual: ₦1,200,000 (Save ₦50,000)
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Pricing Comparison Table */}
        <div className="mt-16 overflow-x-auto">
          <h3 className="text-center text-2xl font-bold text-foreground mb-8">Detailed Plan Comparison</h3>
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b-2 border-border">
                <th className="p-4 text-left font-semibold text-foreground">Feature</th>
                <th className="p-4 text-center font-semibold text-foreground">Basic</th>
                <th className="p-4 text-center font-semibold text-foreground bg-primary/5">
                  Standard
                  <span className="ml-2 inline-block text-xs rounded-full bg-primary px-2 py-0.5 text-primary-foreground">Popular</span>
                </th>
                <th className="p-4 text-center font-semibold text-foreground">Premium</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              <tr>
                <td className="p-4 font-medium text-foreground">Price (Monthly)</td>
                <td className="p-4 text-center text-muted-foreground">₦30,000</td>
                <td className="p-4 text-center text-muted-foreground bg-primary/5">₦70,000</td>
                <td className="p-4 text-center text-muted-foreground">₦100,000</td>
              </tr>
              <tr>
                <td className="p-4 font-medium text-foreground">Price (Annual)</td>
                <td className="p-4 text-center text-muted-foreground">₦360,000</td>
                <td className="p-4 text-center text-muted-foreground bg-primary/5">₦840,000</td>
                <td className="p-4 text-center text-muted-foreground">₦1,200,000</td>
              </tr>
              <tr>
                <td className="p-4 font-medium text-foreground">Members</td>
                <td className="p-4 text-center text-muted-foreground">Up to 100</td>
                <td className="p-4 text-center text-muted-foreground bg-primary/5">Up to 500</td>
                <td className="p-4 text-center text-muted-foreground">Unlimited</td>
              </tr>
              <tr>
                <td className="p-4 font-medium text-foreground">Admin Users</td>
                <td className="p-4 text-center text-muted-foreground">1</td>
                <td className="p-4 text-center text-muted-foreground bg-primary/5">5</td>
                <td className="p-4 text-center text-muted-foreground">Unlimited</td>
              </tr>
              <tr>
                <td className="p-4 font-medium text-foreground">Member Management</td>
                <td className="p-4 text-center"><CheckCircle2 className="h-5 w-5 text-green-600 mx-auto" /></td>
                <td className="p-4 text-center bg-primary/5"><CheckCircle2 className="h-5 w-5 text-green-600 mx-auto" /></td>
                <td className="p-4 text-center"><CheckCircle2 className="h-5 w-5 text-green-600 mx-auto" /></td>
              </tr>
              <tr>
                <td className="p-4 font-medium text-foreground">Savings Tracking</td>
                <td className="p-4 text-center text-muted-foreground">Basic</td>
                <td className="p-4 text-center text-muted-foreground bg-primary/5">Full</td>
                <td className="p-4 text-center text-muted-foreground">Full</td>
              </tr>
              <tr>
                <td className="p-4 font-medium text-foreground">Loan Management</td>
                <td className="p-4 text-center text-muted-foreground">Basic</td>
                <td className="p-4 text-center text-muted-foreground bg-primary/5">Full</td>
                <td className="p-4 text-center text-muted-foreground">Full</td>
              </tr>
              <tr>
                <td className="p-4 font-medium text-foreground">SMS Notifications</td>
                <td className="p-4 text-center"><X className="h-5 w-5 text-red-500 mx-auto" /></td>
                <td className="p-4 text-center text-muted-foreground bg-primary/5">500/month</td>
                <td className="p-4 text-center text-muted-foreground">Unlimited</td>
              </tr>
              <tr>
                <td className="p-4 font-medium text-foreground">Offline Mode</td>
                <td className="p-4 text-center text-muted-foreground">Basic</td>
                <td className="p-4 text-center text-muted-foreground bg-primary/5">Full</td>
                <td className="p-4 text-center text-muted-foreground">Full</td>
              </tr>
              <tr>
                <td className="p-4 font-medium text-foreground">Reporting</td>
                <td className="p-4 text-center text-muted-foreground">Basic</td>
                <td className="p-4 text-center text-muted-foreground bg-primary/5">Advanced</td>
                <td className="p-4 text-center text-muted-foreground">Custom</td>
              </tr>
              <tr>
                <td className="p-4 font-medium text-foreground">Role-Based Access</td>
                <td className="p-4 text-center"><X className="h-5 w-5 text-red-500 mx-auto" /></td>
                <td className="p-4 text-center bg-primary/5"><CheckCircle2 className="h-5 w-5 text-green-600 mx-auto" /></td>
                <td className="p-4 text-center"><CheckCircle2 className="h-5 w-5 text-green-600 mx-auto" /></td>
              </tr>
              <tr>
                <td className="p-4 font-medium text-foreground">Audit Trail</td>
                <td className="p-4 text-center"><X className="h-5 w-5 text-red-500 mx-auto" /></td>
                <td className="p-4 text-center bg-primary/5"><CheckCircle2 className="h-5 w-5 text-green-600 mx-auto" /></td>
                <td className="p-4 text-center text-muted-foreground">Advanced</td>
              </tr>
              <tr>
                <td className="p-4 font-medium text-foreground">Support</td>
                <td className="p-4 text-center text-muted-foreground">Email</td>
                <td className="p-4 text-center text-muted-foreground bg-primary/5">Email + Phone</td>
                <td className="p-4 text-center text-muted-foreground">Dedicated Manager</td>
              </tr>
              <tr>
                <td className="p-4 font-medium text-foreground">Training</td>
                <td className="p-4 text-center"><X className="h-5 w-5 text-red-500 mx-auto" /></td>
                <td className="p-4 text-center bg-primary/5"><X className="h-5 w-5 text-red-500 mx-auto" /></td>
                <td className="p-4 text-center"><CheckCircle2 className="h-5 w-5 text-green-600 mx-auto" /></td>
              </tr>
              <tr>
                <td className="p-4 font-medium text-foreground">API Access</td>
                <td className="p-4 text-center"><X className="h-5 w-5 text-red-500 mx-auto" /></td>
                <td className="p-4 text-center bg-primary/5"><X className="h-5 w-5 text-red-500 mx-auto" /></td>
                <td className="p-4 text-center"><CheckCircle2 className="h-5 w-5 text-green-600 mx-auto" /></td>
              </tr>
              <tr>
                <td className="p-4 font-medium text-foreground">Custom Branding</td>
                <td className="p-4 text-center"><X className="h-5 w-5 text-red-500 mx-auto" /></td>
                <td className="p-4 text-center bg-primary/5"><X className="h-5 w-5 text-red-500 mx-auto" /></td>
                <td className="p-4 text-center"><CheckCircle2 className="h-5 w-5 text-green-600 mx-auto" /></td>
              </tr>
            </tbody>
          </table>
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
                <li>+234 706 059 6914</li>
                <li>No 1 Ogunsiji Close</li>
                <li>S & P Estate, Ikeja, Lagos</li>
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
