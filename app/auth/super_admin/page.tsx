import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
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
  if (!user) redirect("/auth/login")

  // Check if user is super admin
  const { data: superAdmin } = await supabase.from("super_admins").select("*").eq("user_id", user.id).single()

  if (!superAdmin) redirect("/auth/login")

  // Get statistics
  const { data: organizations } = await supabase.from("organizations").select("*")

  const totalOrgs = organizations?.length || 0
  const activeOrgs = organizations?.filter((org) => org.status === "active").length || 0
  const pendingOrgs = organizations?.filter((org) => org.status === "pending").length || 0
  const rejectedOrgs = organizations?.filter((org) => org.status === "rejected").length || 0
  const suspendedOrgs = organizations?.filter((org) => org.status === "suspended").length || 0
  const pausedOrgs = organizations?.filter((org) => org.status === "paused").length || 0

  const { count: totalSuperAdmins } = await supabase.from("super_admins").select("*", { count: "exact", head: true })

  // Get total members across all organizations
  const { count: totalMembers } = await supabase.from("members").select("*", { count: "exact", head: true })

  // Get total loans across all organizations
  const { count: totalLoans } = await supabase.from("loans").select("*", { count: "exact", head: true })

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
              <CardTitle className="text-sm font-medium text-muted-foreground">Super Admins</CardTitle>
              <Shield className="h-5 w-5 text-[#000080]" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-foreground">{totalSuperAdmins || 0}</div>
              <p className="mt-1 text-xs text-muted-foreground">System administrators</p>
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

        {/* Pending Approvals Alert */}
        {pendingOrgs > 0 && (
          <Card className="mb-8 border-orange-200 bg-orange-50">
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
