import {cooperativeActor} from '@/lib/console/server'
import {UpgradeRequired} from '@/components/cooperative/upgrade-required'
import {SUBSCRIPTION_PLANS as FeaturePlans} from '@/lib/utils/subscription'
import { redirect } from "next/navigation"
import { createClient, createAdminClient } from "@/lib/supabase/server"
import { CooperativeNav } from "@/components/cooperative/cooperative-nav"
import { CooperativeStaffManagement } from "@/components/cooperative/cooperative-staff-management"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Lock } from "lucide-react"
import { getSubscriptionLimits } from "@/lib/utils/subscription-access"
import { SUBSCRIPTION_PLANS } from "@/lib/utils/subscription"
import Link from "next/link"

export const dynamic = "force-dynamic"

async function CooperativeStaffPage() {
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

  // Check subscription access for staff management (requires role-based access)
  const limits = getSubscriptionLimits(organization.subscription_plan || "trial")
  
  if (!limits.hasRoleBasedAccess) {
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
                <CardTitle className="text-2xl text-amber-800">Staff Management Not Available</CardTitle>
                <CardDescription className="text-amber-700">
                  Staff management and role-based access control are only available on Standard and Premium plans.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="rounded-lg border bg-white p-4 space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Current Plan:</span>
                    <span className="font-semibold">{planName}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Staff Management:</span>
                    <span className="font-medium text-red-600">Not Available</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Admin Users Allowed:</span>
                    <span className="font-medium">{limits.maxAdmins || 1}</span>
                  </div>
                </div>

                <div className="rounded-lg border-2 border-green-200 bg-green-50 p-4">
                  <h4 className="font-semibold text-green-800 mb-2">Upgrade to Unlock Staff Management</h4>
                  <ul className="list-disc list-inside text-sm text-green-700 space-y-1">
                    <li>Standard Plan: Up to 5 admin users with role-based access</li>
                    <li>Premium Plan: Unlimited admin users</li>
                    <li>Assign roles: Admin, Loan Officer, Auditor</li>
                    <li>Track staff activity and audit trails</li>
                    <li>Secure login credentials for each staff member</li>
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

  // Get cooperative staff/users
  const { data: staff } = await supabase
    .from("cooperative_users")
    .select("*")
    .eq("organization_id", organization.id)
    .order("created_at", { ascending: false })

  // Get members for assignment
  const { data: members } = await supabase
    .from("members")
    .select("id, full_name, email, member_id")
    .eq("organization_id", organization.id)
    .eq("status", "active")

  const cooperativeId = organization.cooperative_id || organization.slug?.toUpperCase()

  return (
    <div className="min-h-screen bg-background">
      <CooperativeNav user={user} organization={organization} pendingCount={0} />

      <main className="container mx-auto p-6">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-foreground">Staff & Roles</h1>
          <p className="text-muted-foreground">Manage staff members and their access roles</p>
        </div>

        <CooperativeStaffManagement
          staff={staff || []}
          members={members || []}
          organizationId={organization.id}
          organizationSlug={organization.slug}
          cooperativeId={cooperativeId}
          currentUserId={user.id}
        />
      </main>
    </div>
  )
}


export default async function FeaturePage(){const actor=await cooperativeActor();if(!actor)redirect('/auth/login');const tier=FeaturePlans[actor.organization.subscription_plan as keyof typeof FeaturePlans]?.tier;if(tier==='standard'||tier==='premium')return CooperativeStaffPage();const {data:org}=await createAdminClient().from('organizations').select('*').eq('id',actor.organizationId).single();return <div className="min-h-screen"><CooperativeNav organization={org}/><main className="mx-auto p-6"><UpgradeRequired feature="staff management"/></main></div>}
