import {cooperativeActor} from '@/lib/console/server'
import {UpgradeRequired} from '@/components/cooperative/upgrade-required'
import {SUBSCRIPTION_PLANS as FeaturePlans} from '@/lib/utils/subscription'
import { redirect } from "next/navigation"
import { createClient, createAdminClient } from "@/lib/supabase/server"
import { CooperativeNav } from "@/components/cooperative/cooperative-nav"
import { CooperativeReports } from "@/components/cooperative/cooperative-reports"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Lock } from "lucide-react"
import { getSubscriptionLimits } from "@/lib/utils/subscription-access"
import { SUBSCRIPTION_PLANS } from "@/lib/utils/subscription"
import Link from "next/link"

export const dynamic = "force-dynamic"

async function CooperativeReportsPage() {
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

  // Check subscription access for advanced reporting
  const limits = getSubscriptionLimits(organization.subscription_plan || "trial")
  
  if (!limits.hasAdvancedReporting) {
    const planName = SUBSCRIPTION_PLANS[organization.subscription_plan as keyof typeof SUBSCRIPTION_PLANS]?.name || "Current Plan"
    
    return (
      <div className="min-h-screen bg-background">
        <CooperativeNav user={user} organization={organization} pendingCount={0} />
        <main className="container mx-auto p-6">
          <div className="max-w-2xl mx-auto">
            <Card className="border-amber-200 bg-amber-50">
              <CardHeader className="text-center">
                <div className="flex justify-center mb-4">
                  <div className="rounded-full bg-amber-100 p-4">
                    <Lock className="h-12 w-12 text-amber-600" />
                  </div>
                </div>
                <CardTitle className="text-2xl text-amber-800">Advanced Reports Not Available</CardTitle>
                <CardDescription className="text-amber-700">
                  Advanced reports and analytics are only available on Standard and Premium plans.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="rounded-lg border bg-white p-4 space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Current Plan:</span>
                    <span className="font-semibold">{planName}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Advanced Reports:</span>
                    <span className="font-medium text-red-600">Not Available</span>
                  </div>
                </div>

                <div className="rounded-lg border-2 border-green-200 bg-green-50 p-4">
                  <h4 className="font-semibold text-green-800 mb-2">Upgrade to Unlock Advanced Reports</h4>
                  <ul className="list-disc list-inside text-sm text-green-700 space-y-1">
                    <li>Detailed financial reports and analytics</li>
                    <li>Member activity and growth trends</li>
                    <li>Loan portfolio analysis</li>
                    <li>Export reports to Excel and PDF</li>
                    <li>Custom date range filtering</li>
                  </ul>
                </div>

                <div className="flex gap-3">
                  <Link href="/auth/cooperative/subscription" className="flex-1">
                    <Button className="w-full">Upgrade Plan</Button>
                  </Link>
                  <Link href="/auth/cooperative" className="flex-1">
                    <Button variant="outline" className="w-full">Back to Dashboard</Button>
                  </Link>
                </div>
              </CardContent>
            </Card>
          </div>
        </main>
      </div>
    )
  }

  // Fetch all necessary data using adminClient
  const { data: members } = await adminClient.from("members").select("*").eq("organization_id", organization.id)
  const { data: loans } = await adminClient.from("loans").select("*").eq("organization_id", organization.id)
  const { data: transactions } = await adminClient.from("transactions").select("*").eq("organization_id", organization.id)

  // Fetch audit logs for activity tracking
  const { data: systemLogs } = await adminClient
    .from("system_activity_logs")
    .select("*")
    .eq("organization_id", organization.id)
    .order("created_at", { ascending: false })
    .limit(100)

  const { data: staffLogs } = await adminClient
    .from("staff_activity_logs")
    .select("*")
    .eq("organization_id", organization.id)
    .order("created_at", { ascending: false })
    .limit(100)

  // Combine audit logs
  const auditLogs = [
    ...(systemLogs || []).map((log) => ({ ...log, source: "system" })),
    ...(staffLogs || []).map((log) => ({ ...log, source: "staff" })),
  ].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())

  return (
    <div className="min-h-screen bg-background">
      <CooperativeNav user={user} organization={organization} pendingCount={0} />

      <main className="container mx-auto p-6">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-foreground">Reports & Analytics</h1>
          <p className="text-muted-foreground">Financial reports and member statistics for {organization.name}</p>
        </div>

        <CooperativeReports
          organization={organization}
          members={members || []}
          loans={loans || []}
          transactions={transactions || []}
          auditLogs={auditLogs}
        />
      </main>
    </div>
  )
}


export default async function FeaturePage(){const actor=await cooperativeActor();if(!actor)redirect('/auth/login');const tier=FeaturePlans[actor.organization.subscription_plan as keyof typeof FeaturePlans]?.tier;if(tier==='standard'||tier==='premium')return CooperativeReportsPage();const {data:org}=await createAdminClient().from('organizations').select('*').eq('id',actor.organizationId).single();return <div className="min-h-screen"><CooperativeNav organization={org}/><main className="mx-auto p-6"><UpgradeRequired feature="advanced reports"/></main></div>}
