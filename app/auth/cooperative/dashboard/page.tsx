import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import {
  Users,
  CreditCard,
  AlertCircle,
  TrendingUp,
  UserPlus,
  Wallet,
  FileText,
  MessageSquare,
  Settings,
} from "lucide-react"
import { CooperativeNav } from "@/components/cooperative/cooperative-nav"
import Link from "next/link"
import { SUBSCRIPTION_PLANS } from "@/lib/utils/subscription"

export default async function CooperativeDashboardPage() {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect("/auth/login")

  // Get admin info and organization
  const { data: admin } = await supabase
    .from("organization_admins")
    .select("*, organizations(*)")
    .eq("user_id", user.id)
    .single()

  if (!admin || !admin.organizations) redirect("/auth/login")

  const org = admin.organizations

  // Get subscription plan details
  const subscriptionPlan = SUBSCRIPTION_PLANS[org.subscription_plan as keyof typeof SUBSCRIPTION_PLANS] || SUBSCRIPTION_PLANS.standard_annual

  if (org.subscription_status === "pending_payment") {
    return (
      <div className="min-h-screen bg-background">
        <CooperativeNav user={user} organization={org} />

        <main className="container mx-auto p-6">
          <div className="max-w-2xl mx-auto">
            <Card className="border-red-200 bg-red-50">
              <CardHeader className="text-center">
                <div className="flex justify-center mb-4">
                  <div className="rounded-full bg-red-100 p-4">
                    <AlertCircle className="h-12 w-12 text-red-600" />
                  </div>
                </div>
                <CardTitle className="text-2xl text-red-800">Payment Required</CardTitle>
                <CardDescription className="text-red-700">
                  Your cooperative account is pending payment activation. Please complete your subscription payment to
                  access all features.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Subscription Summary */}
                <div className="rounded-lg border bg-white p-4 space-y-3">
                  <h4 className="font-semibold">Subscription Details</h4>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Cooperative ID:</span>
                    <span className="font-mono font-bold">{org.cooperative_id}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Organization:</span>
                    <span className="font-medium">{org.name}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Subscription:</span>
                    <span className="font-medium">{subscriptionPlan.name}</span>
                  </div>
                  <div className="flex justify-between text-sm border-t pt-3">
                    <span className="font-semibold">Amount to Pay:</span>
                    <span className="font-bold text-lg text-red-600">
                      ₦{subscriptionPlan.priceNaira.toLocaleString()}
                    </span>
                  </div>
                </div>

                {/* Bank Details */}
                <div className="rounded-lg border bg-blue-50 p-4 space-y-2">
                  <h4 className="font-semibold text-blue-800">Payment Account Details</h4>
                  <div className="text-sm space-y-1">
                    <p>
                      <span className="text-muted-foreground">Bank:</span> <strong>Access Bank</strong>
                    </p>
                    <p>
                      <span className="text-muted-foreground">Account Name:</span>{" "}
                      <strong>TrustCoop Technologies Ltd</strong>
                    </p>
                    <p>
                      <span className="text-muted-foreground">Account Number:</span>{" "}
                      <strong className="font-mono">1234567890</strong>
                    </p>
                  </div>
                </div>

                {/* Instructions */}
                <div className="rounded-lg border bg-amber-50 p-4">
                  <h4 className="font-semibold text-amber-800 mb-2">Payment Instructions</h4>
                  <ol className="list-decimal list-inside text-sm text-amber-700 space-y-1">
                    <li>
                      Make payment of <strong>₦{subscriptionPlan.priceNaira.toLocaleString()}</strong> to the account above
                    </li>
                    <li>
                      Send proof of payment to <strong>support@trustcoopapp.com</strong>
                    </li>
                    <li>
                      Include your Cooperative ID: <strong>{org.cooperative_id}</strong>
                    </li>
                    <li>Your account will be activated within 24 hours</li>
                  </ol>
                </div>

                <div className="text-center text-sm text-muted-foreground">
                  Need help? Contact us at <strong>support@trustcoopapp.com</strong>
                </div>
              </CardContent>
            </Card>
          </div>
        </main>
      </div>
    )
  }

  if (org.status !== "active") {
    return (
      <div className="min-h-screen bg-background">
        <CooperativeNav user={user} organization={org} />

        <main className="container mx-auto p-6">
          <div className="max-w-2xl mx-auto">
            <Card className="border-amber-200 bg-amber-50">
              <CardHeader className="text-center">
                <div className="flex justify-center mb-4">
                  <div className="rounded-full bg-amber-100 p-4">
                    <AlertCircle className="h-12 w-12 text-amber-600" />
                  </div>
                </div>
                <CardTitle className="text-2xl text-amber-800">
                  {org.status === "pending"
                    ? "Account Pending Approval"
                    : org.status === "suspended"
                      ? "Account Suspended"
                      : org.status === "paused"
                        ? "Account Paused"
                        : "Account Inactive"}
                </CardTitle>
                <CardDescription className="text-amber-700">
                  {org.status === "pending"
                    ? "Your cooperative account is pending approval from TrustCoop administrators. You will be notified once approved."
                    : org.status === "suspended"
                      ? "Your cooperative account has been suspended. Please contact support for assistance."
                      : org.status === "paused"
                        ? "Your cooperative account has been temporarily paused. Please contact support for assistance."
                        : "Your cooperative account is currently inactive. Please contact support."}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="rounded-lg border bg-white p-4 space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Cooperative ID:</span>
                    <span className="font-mono font-bold">{org.cooperative_id}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Status:</span>
                    <span className="font-medium capitalize text-amber-600">{org.status}</span>
                  </div>
                </div>
                <div className="text-center text-sm text-muted-foreground">
                  Need help? Contact us at <strong>support@trustcoopapp.com</strong>
                </div>
              </CardContent>
            </Card>
          </div>
        </main>
      </div>
    )
  }

  // Get statistics for active cooperatives
  const { count: totalMembers } = await supabase
    .from("members")
    .select("*", { count: "exact", head: true })
    .eq("organization_id", org.id)

  const { count: pendingMembers } = await supabase
    .from("members")
    .select("*", { count: "exact", head: true })
    .eq("organization_id", org.id)
    .eq("status", "pending")

  const { count: activeLoans } = await supabase
    .from("loans")
    .select("*", { count: "exact", head: true })
    .eq("organization_id", org.id)
    .eq("status", "active")

  const { data: wallet } = await supabase.from("cooperative_wallets").select("*").eq("organization_id", org.id).single()

  // Format currency
  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency: "NGN",
      minimumFractionDigits: 0,
    }).format(amount)
  }

  return (
    <div className="min-h-screen bg-background">
      <CooperativeNav user={user} organization={org} />

      <main className="container mx-auto p-6">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-foreground">Dashboard</h1>
          <p className="text-muted-foreground">Welcome back, {admin.full_name}</p>
        </div>

        {/* Stats Grid */}
        <div className="mb-8 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Total Members</CardTitle>
              <Users className="h-5 w-5 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-foreground">{totalMembers || 0}</div>
              <p className="mt-1 text-xs text-muted-foreground">{pendingMembers || 0} pending approval</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Wallet Balance</CardTitle>
              <Wallet className="h-5 w-5 text-green-600" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-foreground">{formatCurrency(wallet?.balance || 0)}</div>
              <p className="mt-1 text-xs text-muted-foreground">Available funds</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Active Loans</CardTitle>
              <CreditCard className="h-5 w-5 text-orange-500" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-foreground">{activeLoans || 0}</div>
              <p className="mt-1 text-xs text-muted-foreground">Currently disbursed</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Total Deposits</CardTitle>
              <TrendingUp className="h-5 w-5 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-foreground">{formatCurrency(wallet?.total_deposits || 0)}</div>
              <p className="mt-1 text-xs text-muted-foreground">All time deposits</p>
            </CardContent>
          </Card>
        </div>

        {/* Quick Actions */}
        <div className="mb-8">
          <h2 className="text-xl font-semibold mb-4">Quick Actions</h2>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <Link href="/auth/cooperative/members">
              <Card className="cursor-pointer hover:border-primary/50 transition-colors">
                <CardContent className="flex items-center gap-4 p-6">
                  <div className="rounded-full bg-primary/10 p-3">
                    <Users className="h-6 w-6 text-primary" />
                  </div>
                  <div>
                    <h3 className="font-semibold">Members</h3>
                    <p className="text-sm text-muted-foreground">Manage members</p>
                  </div>
                </CardContent>
              </Card>
            </Link>

            <Link href="/auth/cooperative/staff">
              <Card className="cursor-pointer hover:border-primary/50 transition-colors">
                <CardContent className="flex items-center gap-4 p-6">
                  <div className="rounded-full bg-purple-100 p-3">
                    <UserPlus className="h-6 w-6 text-purple-600" />
                  </div>
                  <div>
                    <h3 className="font-semibold">Staff</h3>
                    <p className="text-sm text-muted-foreground">Manage staff</p>
                  </div>
                </CardContent>
              </Card>
            </Link>

            <Link href="/auth/cooperative/wallet">
              <Card className="cursor-pointer hover:border-primary/50 transition-colors">
                <CardContent className="flex items-center gap-4 p-6">
                  <div className="rounded-full bg-orange-100 p-3">
                    <Wallet className="h-6 w-6 text-orange-600" />
                  </div>
                  <div>
                    <h3 className="font-semibold">Wallet</h3>
                    <p className="text-sm text-muted-foreground">View transactions</p>
                  </div>
                </CardContent>
              </Card>
            </Link>

            <Link href="/auth/cooperative/loans">
              <Card className="cursor-pointer hover:border-primary/50 transition-colors">
                <CardContent className="flex items-center gap-4 p-6">
                  <div className="rounded-full bg-blue-100 p-3">
                    <FileText className="h-6 w-6 text-blue-600" />
                  </div>
                  <div>
                    <h3 className="font-semibold">Loans</h3>
                    <p className="text-sm text-muted-foreground">Manage loans</p>
                  </div>
                </CardContent>
              </Card>
            </Link>

            <Link href="/auth/cooperative/sms">
              <Card className="cursor-pointer hover:border-emerald-500/50 transition-colors">
                <CardContent className="flex items-center gap-4 p-6">
                  <div className="rounded-full bg-emerald-100 p-3">
                    <MessageSquare className="h-6 w-6 text-emerald-600" />
                  </div>
                  <div>
                    <h3 className="font-semibold">Send SMS</h3>
                    <p className="text-sm text-muted-foreground">Notify members</p>
                  </div>
                </CardContent>
              </Card>
            </Link>

            <Link href="/auth/cooperative/settings">
              <Card className="cursor-pointer hover:border-gray-500/50 transition-colors">
                <CardContent className="flex items-center gap-4 p-6">
                  <div className="rounded-full bg-gray-100 p-3">
                    <Settings className="h-6 w-6 text-gray-600" />
                  </div>
                  <div>
                    <h3 className="font-semibold">Settings</h3>
                    <p className="text-sm text-muted-foreground">Configure system</p>
                  </div>
                </CardContent>
              </Card>
            </Link>
          </div>
        </div>

        {/* Portal Access Section */}
        <div className="mb-8">
          <h2 className="text-xl font-semibold mb-4">Portal Access</h2>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            <Card className="border-emerald-200 bg-emerald-50">
              <CardHeader>
                <div className="flex items-center gap-3">
                  <div className="rounded-full bg-emerald-100 p-2">
                    <UserPlus className="h-5 w-5 text-emerald-600" />
                  </div>
                  <CardTitle className="text-emerald-900">Member Signup Link</CardTitle>
                </div>
                <CardDescription className="text-emerald-700">
                  Share this link with potential members to join your cooperative
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="rounded-lg bg-white border border-emerald-200 p-3">
                  <p className="text-sm text-muted-foreground mb-1">Member Signup URL:</p>
                  <code className="text-sm font-mono text-emerald-600 break-all">
                    https://www.trustcoopapp.com/member/register
                  </code>
                </div>
                <div className="rounded-lg bg-white border border-emerald-200 p-3">
                  <p className="text-sm text-muted-foreground mb-1">Cooperative ID (for new members):</p>
                  <code className="text-lg font-mono font-bold text-emerald-900">{org.cooperative_id}</code>
                </div>
                <Link href="/member/register">
                  <Button className="w-full bg-emerald-600 hover:bg-emerald-700">Visit Signup Page</Button>
                </Link>
              </CardContent>
            </Card>

            <Card className="border-teal-200 bg-teal-50">
              <CardHeader>
                <div className="flex items-center gap-3">
                  <div className="rounded-full bg-teal-100 p-2">
                    <Users className="h-5 w-5 text-teal-600" />
                  </div>
                  <CardTitle className="text-teal-900">Member Login Portal</CardTitle>
                </div>
                <CardDescription className="text-teal-700">
                  Share this link with your members to access their accounts
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="rounded-lg bg-white border border-teal-200 p-3">
                  <p className="text-sm text-muted-foreground mb-1">Member Login URL:</p>
                  <code className="text-sm font-mono text-teal-600 break-all">
                    https://www.trustcoopapp.com/member/login
                  </code>
                </div>
                <div className="rounded-lg bg-white border border-teal-200 p-3">
                  <p className="text-sm text-muted-foreground mb-1">Cooperative ID (for members to use):</p>
                  <code className="text-lg font-mono font-bold text-teal-900">{org.cooperative_id}</code>
                </div>
                <Link href="/member/login">
                  <Button className="w-full bg-teal-600 hover:bg-teal-700">Visit Member Portal</Button>
                </Link>
              </CardContent>
            </Card>

            <Card className="border-indigo-200 bg-indigo-50">
              <CardHeader>
                <div className="flex items-center gap-3">
                  <div className="rounded-full bg-indigo-100 p-2">
                    <UserPlus className="h-5 w-5 text-indigo-600" />
                  </div>
                  <CardTitle className="text-indigo-900">Staff Login Portal</CardTitle>
                </div>
                <CardDescription className="text-indigo-700">
                  Share this link with your staff (loan officers, auditors)
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="rounded-lg bg-white border border-indigo-200 p-3">
                  <p className="text-sm text-muted-foreground mb-1">Staff Login URL:</p>
                  <code className="text-sm font-mono text-indigo-600 break-all">
                    https://www.trustcoopapp.com/staff/login
                  </code>
                </div>
                <div className="rounded-lg bg-white border border-indigo-200 p-3">
                  <p className="text-sm text-muted-foreground mb-1">Cooperative ID (for staff to use):</p>
                  <code className="text-lg font-mono font-bold text-indigo-900">{org.cooperative_id}</code>
                </div>
                <Link href="/staff/login">
                  <Button className="w-full bg-indigo-600 hover:bg-indigo-700">Visit Staff Portal</Button>
                </Link>
              </CardContent>
            </Card>
          </div>
        </div>

        {/* Pending Members Alert */}
        {(pendingMembers || 0) > 0 && (
          <Card className="border-orange-200 bg-orange-50">
            <CardContent className="flex items-center justify-between p-6">
              <div className="flex items-center gap-3">
                <AlertCircle className="h-5 w-5 text-orange-600" />
                <div>
                  <p className="font-semibold text-orange-900">
                    {pendingMembers} member{(pendingMembers || 0) > 1 ? "s" : ""} awaiting approval
                  </p>
                  <p className="text-sm text-orange-700">Review pending member registrations</p>
                </div>
              </div>
              <Link href="/auth/cooperative/members">
                <Button>Review Now</Button>
              </Link>
            </CardContent>
          </Card>
        )}
      </main>
    </div>
  )
}
