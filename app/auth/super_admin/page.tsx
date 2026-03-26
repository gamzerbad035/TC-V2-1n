import { redirect } from "next/navigation"
import { createClient, createAdminClient } from "@/lib/supabase/server"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Building2, Users, AlertCircle, CheckSquare, Shield } from "lucide-react"
import { OwnerNav } from "@/components/owner/owner-nav"
import { Button } from "@/components/ui/button"
import Link from "next/link"
import Image from "next/image"

export default async function OwnerDashboardPage() {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()
  
  console.log("[v0] Super Admin Page: User retrieved", { userId: user?.id, email: user?.email })
  
  if (!user) redirect("/auth/login")

  // Use admin client to bypass RLS for auth check (user is already authenticated)
  const adminClient = createAdminClient()
  const { data: superAdmin, error: superAdminError } = await adminClient
    .from("super_admins")
    .select("*")
    .eq("user_id", user.id)
    .single()

  console.log("[v0] Super Admin lookup result", {
    found: !!superAdmin,
    error: superAdminError?.message,
    superAdminId: superAdmin?.id,
    role: superAdmin?.role,
    status: superAdmin?.status,
  })

  if (!superAdmin) {
    console.log("[v0] Super admin not found, redirecting to login")
    redirect("/auth/login")
  }

  console.log("[v0] Super admin authenticated successfully:", superAdmin.email)

  // Get statistics using admin client to bypass RLS
  const { data: organizations } = await adminClient.from("organizations").select("*")

  const totalOrgs = organizations?.length || 0
  const activeOrgs = organizations?.filter((org) => org.status === "active").length || 0
  const pendingOrgs = organizations?.filter((org) => org.status === "pending").length || 0
  const rejectedOrgs = organizations?.filter((org) => org.status === "rejected").length || 0
  const suspendedOrgs = organizations?.filter((org) => org.status === "suspended").length || 0
  const pausedOrgs = organizations?.filter((org) => org.status === "paused").length || 0

  // Subscription statistics
  const activeSubscriptions = organizations?.filter((org) => org.subscription_status === "active").length || 0
  const trialSubscriptions = organizations?.filter((org) => org.subscription_status === "trial").length || 0
  const expiredSubscriptions = organizations?.filter((org) => org.subscription_status === "expired").length || 0
  const pendingPayment = organizations?.filter((org) => org.subscription_status === "pending_payment").length || 0

  const { count: totalSuperAdmins } = await adminClient.from("super_admins").select("*", { count: "exact", head: true })

  // Get total members across all organizations
  const { count: totalMembers } = await adminClient.from("members").select("*", { count: "exact", head: true })

  // Get total loans across all organizations
  const { count: totalLoans } = await adminClient.from("loans").select("*", { count: "exact", head: true })

  return (
    <div className="min-h-screen bg-background">
      <OwnerNav user={user} pendingCount={pendingOrgs} />

      <main className="container mx-auto p-6">
        <div className="mb-8 flex items-center gap-4">
          <Image src="/trustcoop-logo.png" alt="TrustCoop" width={60} height={60} className="rounded-lg" />
          <div>
            <h1 className="text-3xl font-bold text-foreground">System Overview</h1>
            <p className="text-muted-foreground">TrustCoop platform administration and monitoring</p>
          </div>
        </div>

        {/* Stats Grid */}
        <div className="mb-8 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Total Organizations</CardTitle>
              <Building2 className="h-5 w-5 text-[#000080]" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-foreground">{totalOrgs}</div>
              <p className="mt-1 text-xs text-muted-foreground">{activeOrgs} active cooperatives online</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Pending Approvals</CardTitle>
              <CheckSquare className="h-5 w-5 text-orange-500" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-foreground">{pendingOrgs}</div>
              <p className="mt-1 text-xs text-muted-foreground">
                {pendingOrgs > 0 ? "Awaiting your review" : "No pending approvals"}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Active Subscriptions</CardTitle>
              <Shield className="h-5 w-5 text-green-600" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-foreground">{activeSubscriptions}</div>
              <p className="mt-1 text-xs text-muted-foreground">{trialSubscriptions} on trial</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Total Members</CardTitle>
              <Users className="h-5 w-5 text-[#000080]" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-foreground">{totalMembers || 0}</div>
              <p className="mt-1 text-xs text-muted-foreground">Across all cooperatives</p>
            </CardContent>
          </Card>
        </div>

        {/* Subscription Stats */}
        <div className="mb-8">
          <h2 className="mb-4 text-xl font-semibold text-foreground">Subscription Overview</h2>
          <div className="grid gap-6 md:grid-cols-4">
            <Card className="border-green-200 bg-green-50">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-green-700">Active Paid</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-green-900">{activeSubscriptions}</div>
              </CardContent>
            </Card>

            <Card className="border-blue-200 bg-blue-50">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-blue-700">Free Trial (7 Days)</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-blue-900">{trialSubscriptions}</div>
              </CardContent>
            </Card>

            <Card className="border-orange-200 bg-orange-50">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-orange-700">Pending Payment</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-orange-900">{pendingPayment}</div>
              </CardContent>
            </Card>

            <Card className="border-red-200 bg-red-50">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-red-700">Expired</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-red-900">{expiredSubscriptions}</div>
              </CardContent>
            </Card>
          </div>
        </div>

        {/* Action Alerts */}
        <div className="mb-8 space-y-4">
          {pendingOrgs > 0 && (
            <Card className="border-orange-200 bg-orange-50">
              <CardContent className="flex items-center justify-between p-6">
                <div className="flex items-center gap-3">
                  <AlertCircle className="h-5 w-5 text-orange-600" />
                  <div>
                    <p className="font-semibold text-orange-900">
                      {pendingOrgs} cooperative{pendingOrgs > 1 ? "s" : ""} awaiting approval
                    </p>
                    <p className="text-sm text-orange-700">Review pending registrations to activate cooperatives</p>
                  </div>
                </div>
                <Link href="/auth/super_admin/approvals">
                  <Button className="bg-[#000080] hover:bg-[#000066]">Review Now</Button>
                </Link>
              </CardContent>
            </Card>
          )}

          {pendingPayment > 0 && (
            <Card className="border-blue-200 bg-blue-50">
              <CardContent className="flex items-center justify-between p-6">
                <div className="flex items-center gap-3">
                  <AlertCircle className="h-5 w-5 text-blue-600" />
                  <div>
                    <p className="font-semibold text-blue-900">
                      {pendingPayment} cooperative{pendingPayment > 1 ? "s" : ""} pending payment confirmation
                    </p>
                    <p className="text-sm text-blue-700">Activate subscriptions after payment verification</p>
                  </div>
                </div>
                <Link href="/auth/super_admin/subscriptions">
                  <Button className="bg-blue-600 hover:bg-blue-700">Manage Subscriptions</Button>
                </Link>
              </CardContent>
            </Card>
          )}
        </div>

        {/* System Status */}
        <div className="mb-8 grid gap-6 md:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Active Cooperatives</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-[#000080]">{activeOrgs}</div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Paused/Suspended</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-orange-600">{pausedOrgs + suspendedOrgs}</div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Total Loans</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-[#000080]">{totalLoans || 0}</div>
            </CardContent>
          </Card>
        </div>

        {/* Recent Organizations */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Recent Organizations</CardTitle>
                <CardDescription>Latest registered cooperative societies</CardDescription>
              </div>
              <Link href="/auth/super_admin/organizations">
                <Button variant="outline" size="sm">
                  View All
                </Button>
              </Link>
            </div>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {organizations && organizations.length > 0 ? (
                organizations.slice(0, 5).map((org) => (
                  <div key={org.id} className="flex items-center justify-between rounded-lg border border-border p-4">
                    <div className="flex-1">
                      <h3 className="font-semibold text-foreground">{org.name}</h3>
                      <p className="text-sm text-muted-foreground">
                        {org.email} • {org.cooperative_id}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Subscription: {org.subscription_plan?.replace("_", " ").toUpperCase()} •{" "}
                        {org.subscription_end_date
                          ? `Expires ${new Date(org.subscription_end_date).toLocaleDateString()}`
                          : "No subscription"}
                      </p>
                    </div>
                    <div>
                      <span
                        className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-medium ${
                          org.status === "active"
                            ? "bg-blue-50 text-[#000080]"
                            : org.status === "pending"
                              ? "bg-orange-50 text-orange-600"
                              : org.status === "rejected"
                                ? "bg-red-50 text-red-600"
                                : org.status === "suspended" || org.status === "paused"
                                  ? "bg-gray-50 text-gray-600"
                                  : "bg-gray-50 text-gray-600"
                        }`}
                      >
                        {org.status}
                      </span>
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-center text-sm text-muted-foreground">No organizations registered yet</p>
              )}
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  )
}
