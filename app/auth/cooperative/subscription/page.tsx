import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { OrgNav } from "@/components/org/org-nav"
import { CheckCircle2, Calendar, CreditCard, AlertCircle, X } from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { SUBSCRIPTION_PLANS } from "@/lib/utils/subscription"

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

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect("/auth/login")

  const { data: orgAdmin } = await supabase
    .from("organization_admins")
    .select("organization_id")
    .eq("user_id", user.id)
    .single()

  if (!orgAdmin) redirect("/auth/login")

  const { data: organization } = await supabase
    .from("organizations")
    .select("*")
    .eq("id", orgAdmin.organization_id)
    .single()

  if (!organization) redirect("/auth/login")

  const isExpiringSoon = organization.subscription_end_date
    ? new Date(organization.subscription_end_date) <= new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
    : false

  return (
    <div className="min-h-screen bg-background">
      <OrgNav user={user} organization={organization} />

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
                <p className="text-2xl font-bold text-foreground">Annual Subscription</p>
                <p className="text-sm text-muted-foreground">{SUBSCRIPTION_PRICE.label} / year</p>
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

        <Card>
          <CardHeader>
            <CardTitle>Choose Your Plan</CardTitle>
            <CardDescription>Select the perfect plan for your cooperative</CardDescription>
          </CardHeader>
          <CardContent>
            <Tabs defaultValue="annual" className="w-full">
              <TabsList className="grid w-full grid-cols-2 mb-8">
                <TabsTrigger value="monthly">Monthly Billing</TabsTrigger>
                <TabsTrigger value="annual">
                  Annual Billing
                  <Badge variant="secondary" className="ml-2">Save More</Badge>
                </TabsTrigger>
              </TabsList>

              <TabsContent value="monthly" className="space-y-6">
                <div className="grid gap-6 lg:grid-cols-3">
                  {/* Basic Monthly */}
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-lg">Basic</CardTitle>
                      <div className="text-3xl font-bold text-foreground">
                        ₦{PLANS.basic.monthly.priceNaira.toLocaleString()}
                        <span className="text-base font-normal text-muted-foreground">/month</span>
                      </div>
                      <p className="text-sm text-muted-foreground">Up to {PLANS.basic.monthly.maxMembers} members</p>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <ul className="space-y-2 text-sm">
                        {PLANS.basic.monthly.features.slice(0, 6).map((feature, i) => (
                          <li key={i} className="flex items-start gap-2">
                            <CheckCircle2 className="h-4 w-4 text-green-600 mt-0.5 shrink-0" />
                            <span>{feature}</span>
                          </li>
                        ))}
                      </ul>
                      <Button className="w-full" variant="outline">Select Basic</Button>
                    </CardContent>
                  </Card>

                  {/* Standard Monthly */}
                  <Card className="border-primary shadow-lg relative">
                    <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                      <Badge className="bg-primary">Most Popular</Badge>
                    </div>
                    <CardHeader className="pt-8">
                      <CardTitle className="text-lg">Standard</CardTitle>
                      <div className="text-3xl font-bold text-foreground">
                        ₦{PLANS.standard.monthly.priceNaira.toLocaleString()}
                        <span className="text-base font-normal text-muted-foreground">/month</span>
                      </div>
                      <p className="text-sm text-muted-foreground">Up to {PLANS.standard.monthly.maxMembers} members</p>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <ul className="space-y-2 text-sm">
                        {PLANS.standard.monthly.features.slice(0, 7).map((feature, i) => (
                          <li key={i} className="flex items-start gap-2">
                            <CheckCircle2 className="h-4 w-4 text-green-600 mt-0.5 shrink-0" />
                            <span>{feature}</span>
                          </li>
                        ))}
                      </ul>
                      <Button className="w-full">Select Standard</Button>
                    </CardContent>
                  </Card>

                  {/* Premium Monthly */}
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-lg">Premium</CardTitle>
                      <div className="text-3xl font-bold text-foreground">
                        ₦{PLANS.premium.monthly.priceNaira.toLocaleString()}
                        <span className="text-base font-normal text-muted-foreground">/month</span>
                      </div>
                      <p className="text-sm text-muted-foreground">Unlimited members</p>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <ul className="space-y-2 text-sm">
                        {PLANS.premium.monthly.features.slice(0, 7).map((feature, i) => (
                          <li key={i} className="flex items-start gap-2">
                            <CheckCircle2 className="h-4 w-4 text-green-600 mt-0.5 shrink-0" />
                            <span>{feature}</span>
                          </li>
                        ))}
                      </ul>
                      <Button className="w-full" variant="outline">Contact Sales</Button>
                    </CardContent>
                  </Card>
                </div>
              </TabsContent>

              <TabsContent value="annual" className="space-y-6">
                <div className="grid gap-6 lg:grid-cols-3">
                  {/* Basic Annual */}
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-lg">Basic</CardTitle>
                      <div className="text-3xl font-bold text-foreground">
                        ₦{PLANS.basic.annual.priceNaira.toLocaleString()}
                        <span className="text-base font-normal text-muted-foreground">/year</span>
                      </div>
                      <p className="text-sm text-muted-foreground">Up to {PLANS.basic.annual.maxMembers} members</p>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <ul className="space-y-2 text-sm">
                        {PLANS.basic.annual.features.slice(0, 6).map((feature, i) => (
                          <li key={i} className="flex items-start gap-2">
                            <CheckCircle2 className="h-4 w-4 text-green-600 mt-0.5 shrink-0" />
                            <span>{feature}</span>
                          </li>
                        ))}
                      </ul>
                      <Button className="w-full" variant="outline">Select Basic</Button>
                    </CardContent>
                  </Card>

                  {/* Standard Annual */}
                  <Card className="border-primary shadow-lg relative">
                    <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                      <Badge className="bg-primary">Most Popular</Badge>
                    </div>
                    <CardHeader className="pt-8">
                      <CardTitle className="text-lg">Standard</CardTitle>
                      <div className="text-3xl font-bold text-foreground">
                        ₦{PLANS.standard.annual.priceNaira.toLocaleString()}
                        <span className="text-base font-normal text-muted-foreground">/year</span>
                      </div>
                      <p className="text-sm text-green-600 font-medium">Save ₦{PLANS.standard.annual.savings?.toLocaleString()}!</p>
                      <p className="text-sm text-muted-foreground">Up to {PLANS.standard.annual.maxMembers} members</p>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <ul className="space-y-2 text-sm">
                        {PLANS.standard.annual.features.slice(0, 7).map((feature, i) => (
                          <li key={i} className="flex items-start gap-2">
                            <CheckCircle2 className="h-4 w-4 text-green-600 mt-0.5 shrink-0" />
                            <span>{feature}</span>
                          </li>
                        ))}
                      </ul>
                      <Button className="w-full">Select Standard</Button>
                    </CardContent>
                  </Card>

                  {/* Premium Annual */}
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-lg">Premium</CardTitle>
                      <div className="text-3xl font-bold text-foreground">
                        ₦{PLANS.premium.annual.priceNaira.toLocaleString()}
                        <span className="text-base font-normal text-muted-foreground">/year</span>
                      </div>
                      <p className="text-sm text-green-600 font-medium">Save ₦{PLANS.premium.annual.savings?.toLocaleString()}!</p>
                      <p className="text-sm text-muted-foreground">Unlimited members</p>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <ul className="space-y-2 text-sm">
                        {PLANS.premium.annual.features.slice(0, 7).map((feature, i) => (
                          <li key={i} className="flex items-start gap-2">
                            <CheckCircle2 className="h-4 w-4 text-green-600 mt-0.5 shrink-0" />
                            <span>{feature}</span>
                          </li>
                        ))}
                      </ul>
                      <Button className="w-full" variant="outline">Contact Sales</Button>
                    </CardContent>
                  </Card>
                </div>
              </TabsContent>
            </Tabs>

            {/* Payment Instructions */}
            <div className="mt-12 rounded-lg border bg-muted/50 p-6">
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
