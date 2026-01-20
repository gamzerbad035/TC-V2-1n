import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { OwnerNav } from "@/components/owner/owner-nav"
import { SubscriptionManagement } from "@/components/owner/subscription-management"

export default async function SubscriptionsPage() {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect("/auth/login")

  // Check if user is super admin
  const { data: superAdmin } = await supabase.from("super_admins").select("*").eq("user_id", user.id).single()

  if (!superAdmin) redirect("/auth/login")

  // Get organizations with pending payment or that need subscription management
  const { data: pendingPaymentOrgs } = await supabase
    .from("organizations")
    .select("*")
    .eq("subscription_status", "pending_payment")
    .order("created_at", { ascending: false })

  const { data: activeOrgs } = await supabase
    .from("organizations")
    .select("*")
    .eq("subscription_status", "active")
    .order("created_at", { ascending: false })

  const { data: expiredOrgs } = await supabase
    .from("organizations")
    .select("*")
    .in("subscription_status", ["expired", "cancelled", "suspended"])
    .order("created_at", { ascending: false })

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
}
