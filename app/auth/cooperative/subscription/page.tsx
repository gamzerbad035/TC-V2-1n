import { redirect } from "next/navigation"
import { createClient, createAdminClient } from "@/lib/supabase/server"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { CooperativeNav } from "@/components/cooperative/cooperative-nav"
import { CheckCircle2, Calendar, CreditCard, AlertCircle, X } from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { SUBSCRIPTION_PLANS } from "@/lib/utils/subscription"
import { PlanUpgradeManager } from "@/components/subscription/plan-upgrade-manager"

export const dynamic = "force-dynamic"

const PLANS = {
  basic: {
    monthly: SUBSCRIPTION_PLANS.basic_monthly,
    annual: SUBSCRIPTION_PLANS.basic_annual,
  },
  standard: {
    monthly: SUBSCRIPTION_PLANS.standard_monthly,
    annual: SUBSCRIPTION_PLANS.standard_annual,
  },
  premium: {
    monthly: SUBSCRIPTION_PLANS.premium_monthly,
    annual: SUBSCRIPTION_PLANS.premium_annual,
  },
}

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    minimumFractionDigits: 0,
  }).format(amount)
}

export default async function SubscriptionPage() {
  const supabase = await createClient()
  const adminClient = createAdminClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect("/auth/login")

  const { data: orgAdmin } = await adminClient
    .from("organization_admins")
    .select("organization_id")
    .eq("user_id", user.id)
    .maybeSingle()

  if (!orgAdmin?.organization_id) redirect("/auth/login")

  const { data: organization } = await adminClient
    .from("organizations")
    .select("*")
    .eq("id", orgAdmin.organization_id)
    .maybeSingle()

  if (!organization) redirect("/auth/login")

  const isExpiringSoon = organization.subscription_end_date
    ? new Date(organization.subscription_end_date) <= new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
    : false

  return (
    <div className="min-h-screen bg-background">
      <CooperativeNav user={user} organization={organization} pendingCount={0} />

      <main className="container mx-auto max-w-4xl p-6">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-foreground">Subscription</h1>
          <p className="text-muted-foreground">Manage your subscription plan</p>
        </div>

        {organization.subscription_status === "expired" && (
          <Alert variant="destructive" className="mb-6">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Subscription Expired</AlertTitle>
            <AlertDescription>
              Your subscription has expired. Please renew to continue using TrustCoop.
            </AlertDescription>
          </Alert>
        )}

        {isExpiringSoon && organization.subscription_status === "active" && (
          <Alert className="mb-6">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Subscription Expiring Soon</AlertTitle>
            <AlertDescription>
              Your subscription expires on{" "}
              {organization.subscription_end_date && new Date(organization.subscription_end_date).toLocaleDateString()}.
              Renew now to avoid interruption.
            </AlertDescription>
          </Alert>
        )}

        <Card className="mb-6">
          <CardHeader>
            <CardTitle>Current Plan</CardTitle>
            <CardDescription>Your active subscription details</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <CreditCard className="h-4 w-4" />
                  Plan
                </div>
                <p className="text-2xl font-bold text-foreground">
                  {SUBSCRIPTION_PLANS[organization.subscription_plan as keyof typeof SUBSCRIPTION_PLANS]?.name || "Unknown Plan"}
                </p>
                <p className="text-sm text-muted-foreground">
                  ₦{SUBSCRIPTION_PLANS[organization.subscription_plan as keyof typeof SUBSCRIPTION_PLANS]?.priceNaira.toLocaleString() || 0}
                  {organization.subscription_plan?.includes("monthly") ? " / month" : " / year"}
                </p>
              </div>

              <div className="space-y-2">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Calendar className="h-4 w-4" />
                  Status
                </div>
                <p className="text-2xl font-bold capitalize text-foreground">{organization.subscription_status}</p>
              </div>
            </div>

            <div className="grid gap-4 rounded-lg border border-border bg-muted/50 p-4 md:grid-cols-2">
              <div>
                <p className="text-sm text-muted-foreground">Start Date</p>
                <p className="mt-1 font-medium text-foreground">
                  {organization.subscription_start_date &&
                    new Date(organization.subscription_start_date).toLocaleDateString()}
                </p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">End Date</p>
                <p className="mt-1 font-medium text-foreground">
                  {organization.subscription_end_date &&
                    new Date(organization.subscription_end_date).toLocaleDateString()}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Plan Upgrade/Change Manager */}
        <PlanUpgradeManager
          currentPlan={organization.subscription_plan}
          organizationId={organization.id}
          organizationName={organization.name}
        />

        {/* Payment Instructions Card */}
        <Card>
          <CardHeader>
            <CardTitle>Payment Instructions</CardTitle>
            <CardDescription>How to complete your subscription payment</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="rounded-lg border bg-muted/50 p-6">
              <h4 className="font-semibold mb-4">Payment Instructions</h4>
              <div className="space-y-4">
                <div className="rounded-lg bg-background border p-4">
                  <p className="text-sm text-muted-foreground mb-2">Bank Account Details:</p>
                  <div className="space-y-1 text-sm">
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
                <ol className="list-decimal list-inside text-sm text-muted-foreground space-y-2">
                  <li>Choose your preferred plan and billing cycle above</li>
                  <li>Make payment to the account above</li>
                  <li>
                    Send proof of payment to <strong className="text-foreground">support@trustcoopapp.com</strong>
                  </li>
                  <li>
                    Include your Cooperative ID:{" "}
                    <strong className="text-foreground font-mono">{organization.cooperative_id}</strong>
                  </li>
                  <li>Your subscription will be activated within 24 hours</li>
                </ol>
              </div>
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  )
}

