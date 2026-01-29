import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { OwnerNav } from "@/components/owner/owner-nav"
import { SubscriptionManagement } from "@/components/owner/subscription-management"

export default async function SubscriptionsPage() {
  try {
    const supabase = await createClient()

    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) redirect("/auth/login")

    // Check if user is super admin
    const { data: superAdmin, error: adminError } = await supabase
      .from("super_admins")
      .select("*")
      .eq("user_id", user.id)
      .single()

    if (adminError || !superAdmin) {
      console.error("[v0] Error fetching super admin:", adminError)
      redirect("/auth/login")
    }

    // Get organizations with pending payment or that need subscription management
    const { data: pendingPaymentOrgs, error: pendingError } = await supabase
      .from("organizations")
      .select("*")
      .eq("subscription_status", "pending_payment")
      .order("created_at", { ascending: false })

    if (pendingError) {
      console.error("[v0] Error fetching pending payment orgs:", pendingError)
    }

    const { data: activeOrgs, error: activeError } = await supabase
      .from("organizations")
      .select("*")
      .eq("subscription_status", "active")
      .order("created_at", { ascending: false })

    if (activeError) {
      console.error("[v0] Error fetching active orgs:", activeError)
    }

    const { data: expiredOrgs, error: expiredError } = await supabase
      .from("organizations")
      .select("*")
      .in("subscription_status", ["expired", "cancelled", "suspended"])
      .order("created_at", { ascending: false })

    if (expiredError) {
      console.error("[v0] Error fetching expired orgs:", expiredError)
    }

    const pendingCount = pendingPaymentOrgs?.length || 0

    return (
      <div className="min-h-screen bg-background">
        <OwnerNav user={user} pendingCount={pendingCount} />

        <main className="container mx-auto p-6">
          <div className="mb-8">
            <h1 className="text-3xl font-bold text-foreground">Subscription Management</h1>
            <p className="text-muted-foreground">Activate, deactivate, and manage cooperative subscriptions</p>
          </div>

          <div className="space-y-6">
            {/* Pending Payment */}
            <Card className="border-red-200">
              <CardHeader>
                <CardTitle className="text-red-700">Pending Payment ({pendingPaymentOrgs?.length || 0})</CardTitle>
                <CardDescription>Cooperatives awaiting payment confirmation</CardDescription>
              </CardHeader>
              <CardContent>
                <SubscriptionManagement organizations={pendingPaymentOrgs || []} type="pending_payment" />
              </CardContent>
            </Card>

            {/* Active Subscriptions */}
            <Card>
              <CardHeader>
                <CardTitle className="text-green-700">Active Subscriptions ({activeOrgs?.length || 0})</CardTitle>
                <CardDescription>Currently active cooperative subscriptions</CardDescription>
              </CardHeader>
              <CardContent>
                <SubscriptionManagement organizations={activeOrgs || []} type="active" />
              </CardContent>
            </Card>

            {/* Expired/Inactive */}
            <Card>
              <CardHeader>
                <CardTitle className="text-gray-700">Expired/Inactive ({expiredOrgs?.length || 0})</CardTitle>
                <CardDescription>Expired, cancelled, or suspended subscriptions</CardDescription>
              </CardHeader>
              <CardContent>
                <SubscriptionManagement organizations={expiredOrgs || []} type="inactive" />
              </CardContent>
            </Card>
          </div>
        </main>
      </div>
    )
  } catch (error) {
    console.error("[v0] Error in subscriptions page:", error)
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <Card className="max-w-md">
          <CardHeader>
            <CardTitle className="text-destructive">Error Loading Subscriptions</CardTitle>
            <CardDescription>
              {error instanceof Error ? error.message : "An unexpected error occurred while loading subscriptions"}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground mb-4">
              Please try refreshing the page or contact support if the problem persists.
            </p>
          </CardContent>
        </Card>
      </div>
    )
  }
}
