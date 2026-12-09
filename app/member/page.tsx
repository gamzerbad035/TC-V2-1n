import Link from "next/link"
import Image from "next/image"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Wallet,
  PiggyBank,
  FileText,
  Shield,
  Users,
  TrendingUp,
  ArrowRight,
  CheckCircle,
  Smartphone,
  CreditCard,
} from "lucide-react"

export default function MemberPortalPage() {
  const features = [
    {
      icon: Wallet,
      title: "Digital Wallet",
      description: "Generate your unique account number and manage funds securely",
    },
    {
      icon: PiggyBank,
      title: "Savings & Contributions",
      description: "Track your savings and monthly contributions in real-time",
    },
    {
      icon: FileText,
      title: "Loan Applications",
      description: "Apply for loans and track your application status easily",
    },
    {
      icon: TrendingUp,
      title: "Financial Insights",
      description: "View transaction history and financial reports",
    },
  ]

  const benefits = [
    "Instant access to your cooperative account",
    "Secure digital wallet with virtual account",
    "Easy loan application process",
    "Real-time transaction notifications",
    "Track repayments and savings",
    "Access cooperative services anytime",
  ]

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-50 via-white to-blue-50">
      {/* Header */}
      <header className="border-b bg-white/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2">
            <Image src="/coovantaos-logo.png" alt="CoovantaOS" width={120} height={35} />
          </Link>
          <div className="flex items-center gap-3">
            <Button variant="ghost" asChild>
              <Link href="/member/login">Sign In</Link>
            </Button>
            <Button asChild className="bg-[#0055E7] hover:bg-[#0044B8]">
              <Link href="/member/signup">Join Now</Link>
            </Button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="py-16 md:py-24">
        <div className="container mx-auto px-4">
          <div className="grid md:grid-cols-2 gap-12 items-center">
            <div>
              <div className="inline-flex items-center gap-2 bg-indigo-100 text-indigo-700 px-4 py-2 rounded-full text-sm font-medium mb-6">
                <Users className="h-4 w-4" />
                Member Portal
              </div>
              <h1 className="text-4xl md:text-5xl font-bold text-foreground mb-6 leading-tight">
                Your Cooperative <br />
                <span className="text-[#0055E7]">Membership Hub</span>
              </h1>
              <p className="text-lg text-muted-foreground mb-8 leading-relaxed">
                Access your cooperative account, manage your wallet, apply for loans, track contributions, and enjoy all
                membership benefits from one secure platform.
              </p>
              <div className="flex flex-col sm:flex-row gap-4">
                <Button size="lg" asChild className="bg-[#0055E7] hover:bg-[#0044B8]">
                  <Link href="/member/login">
                    Sign In to Dashboard
                    <ArrowRight className="ml-2 h-5 w-5" />
                  </Link>
                </Button>
                <Button size="lg" variant="outline" asChild>
                  <Link href="/member/signup">Create Account</Link>
                </Button>
              </div>
            </div>
            <div className="relative">
              <div className="bg-gradient-to-br from-[#0055E7] to-indigo-600 rounded-2xl p-8 text-white shadow-2xl">
                <div className="flex items-center gap-3 mb-6">
                  <div className="w-12 h-12 bg-white/20 rounded-xl flex items-center justify-center">
                    <Smartphone className="h-6 w-6" />
                  </div>
                  <div>
                    <p className="text-sm text-indigo-100">Member Dashboard</p>
                    <p className="font-semibold">Welcome, Member</p>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4 mb-6">
                  <div className="bg-white/10 rounded-xl p-4">
                    <p className="text-sm text-indigo-100">Wallet Balance</p>
                    <p className="text-2xl font-bold">₦250,000</p>
                  </div>
                  <div className="bg-white/10 rounded-xl p-4">
                    <p className="text-sm text-indigo-100">Total Savings</p>
                    <p className="text-2xl font-bold">₦1.2M</p>
                  </div>
                </div>
                <div className="flex items-center gap-3 bg-white/10 rounded-xl p-4">
                  <CreditCard className="h-8 w-8" />
                  <div>
                    <p className="text-sm text-indigo-100">Virtual Account</p>
                    <p className="font-mono font-semibold">0123456789</p>
                  </div>
                </div>
              </div>
              <div className="absolute -bottom-4 -right-4 w-24 h-24 bg-amber-400 rounded-2xl -z-10" />
              <div className="absolute -top-4 -left-4 w-16 h-16 bg-indigo-200 rounded-xl -z-10" />
            </div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="py-16 bg-white">
        <div className="container mx-auto px-4">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold mb-4">Everything You Need</h2>
            <p className="text-muted-foreground max-w-2xl mx-auto">
              Manage your cooperative membership with powerful tools designed for modern financial management
            </p>
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            {features.map((feature, index) => (
              <Card key={index} className="border-0 shadow-lg hover:shadow-xl transition-shadow">
                <CardHeader>
                  <div className="w-12 h-12 bg-indigo-100 rounded-xl flex items-center justify-center mb-4">
                    <feature.icon className="h-6 w-6 text-[#0055E7]" />
                  </div>
                  <CardTitle className="text-lg">{feature.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <CardDescription>{feature.description}</CardDescription>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Benefits */}
      <section className="py-16">
        <div className="container mx-auto px-4">
          <div className="grid md:grid-cols-2 gap-12 items-center">
            <div>
              <h2 className="text-3xl font-bold mb-6">Member Benefits</h2>
              <p className="text-muted-foreground mb-8">
                Join thousands of cooperative members enjoying seamless financial management with CoovantaOS.
              </p>
              <ul className="space-y-4">
                {benefits.map((benefit, index) => (
                  <li key={index} className="flex items-center gap-3">
                    <div className="w-6 h-6 bg-indigo-100 rounded-full flex items-center justify-center flex-shrink-0">
                      <CheckCircle className="h-4 w-4 text-[#0055E7]" />
                    </div>
                    <span>{benefit}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="bg-gradient-to-br from-slate-900 to-slate-800 rounded-2xl p-8 text-white">
              <div className="flex items-center gap-3 mb-6">
                <Shield className="h-8 w-8 text-indigo-400" />
                <div>
                  <h3 className="font-semibold">Secure & Trusted</h3>
                  <p className="text-sm text-slate-400">Bank-grade security</p>
                </div>
              </div>
              <div className="space-y-4">
                <div className="bg-white/5 rounded-lg p-4">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm text-slate-400">Data Encryption</span>
                    <span className="text-indigo-400 text-sm">256-bit SSL</span>
                  </div>
                  <div className="w-full bg-slate-700 rounded-full h-2">
                    <div className="bg-indigo-500 h-2 rounded-full w-full" />
                  </div>
                </div>
                <div className="bg-white/5 rounded-lg p-4">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm text-slate-400">Transaction Security</span>
                    <span className="text-indigo-400 text-sm">PCI Compliant</span>
                  </div>
                  <div className="w-full bg-slate-700 rounded-full h-2">
                    <div className="bg-indigo-500 h-2 rounded-full w-full" />
                  </div>
                </div>
                <div className="bg-white/5 rounded-lg p-4">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm text-slate-400">Identity Protection</span>
                    <span className="text-indigo-400 text-sm">2FA Enabled</span>
                  </div>
                  <div className="w-full bg-slate-700 rounded-full h-2">
                    <div className="bg-indigo-500 h-2 rounded-full w-full" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-16 bg-[#0055E7]">
        <div className="container mx-auto px-4 text-center">
          <h2 className="text-3xl font-bold text-white mb-4">Ready to Get Started?</h2>
          <p className="text-indigo-100 mb-8 max-w-2xl mx-auto">
            Join your cooperative on CoovantaOS today and enjoy seamless access to all your membership benefits.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Button size="lg" variant="secondary" asChild>
              <Link href="/member/signup">
                Register Now
                <ArrowRight className="ml-2 h-5 w-5" />
              </Link>
            </Button>
            <Button
              size="lg"
              variant="outline"
              asChild
              className="bg-transparent text-white border-white hover:bg-white hover:text-[#0055E7]"
            >
              <Link href="/member/login">Sign In</Link>
            </Button>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="py-8 bg-slate-900 text-slate-400">
        <div className="container mx-auto px-4">
          <div className="flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <Image
                src="/coovantaos-logo.png"
                alt="CoovantaOS"
                width={100}
                height={30}
                className="brightness-0 invert"
              />
            </div>
            <p className="text-sm">&copy; {new Date().getFullYear()} CoovantaOS. All rights reserved.</p>
            <div className="flex items-center gap-6 text-sm">
              <Link href="/terms" className="hover:text-white transition-colors">
                Terms
              </Link>
              <Link href="/privacy" className="hover:text-white transition-colors">
                Privacy
              </Link>
              <Link href="/contact" className="hover:text-white transition-colors">
                Contact
              </Link>
            </div>
          </div>
        </div>
      </footer>
    </div>
  )
}
