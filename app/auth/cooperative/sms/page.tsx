import {cooperativeActor} from '@/lib/console/server'
import {UpgradeRequired} from '@/components/cooperative/upgrade-required'
import {SUBSCRIPTION_PLANS as FeaturePlans} from '@/lib/utils/subscription'
import { redirect } from "next/navigation"
import { createClient, createAdminClient } from "@/lib/supabase/server"
import { CooperativeNav } from "@/components/cooperative/cooperative-nav"
import { SMSManager } from "@/components/cooperative/sms-manager"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { CheckCircle2, AlertCircle, Lock } from "lucide-react"
import { getSubscriptionLimits } from "@/lib/utils/subscription-access"
import { SUBSCRIPTION_PLANS } from "@/lib/utils/subscription"
import Link from "next/link"

export const dynamic = "force-dynamic"

async function SMSPage() {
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

  // Check subscription access for SMS
  const limits = getSubscriptionLimits(organization.subscription_plan || "trial")
  
  if (!limits.hasSMSNotifications) {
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
                <CardTitle className="text-2xl text-amber-800">SMS Feature Not Available</CardTitle>
                <CardDescription className="text-amber-700">
                  SMS notifications are only available on Standard and Premium plans.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="rounded-lg border bg-white p-4 space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Current Plan:</span>
                    <span className="font-semibold">{planName}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">SMS Access:</span>
                    <span className="font-medium text-red-600">Not Available</span>
                  </div>
                </div>

                <div className="rounded-lg border-2 border-green-200 bg-green-50 p-4">
                  <h4 className="font-semibold text-green-800 mb-2">Upgrade to Unlock SMS</h4>
                  <ul className="list-disc list-inside text-sm text-green-700 space-y-1">
                    <li>Send bulk SMS notifications to members</li>
                    <li>Standard Plan: 500 SMS/month</li>
                    <li>Premium Plan: Unlimited SMS</li>
                    <li>Track SMS delivery and history</li>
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

  // Get all members for SMS sending
  const { data: members } = await supabase
    .from("members")
    .select("id, full_name, phone, email, member_id")
    .eq("organization_id", organization.id)
    .eq("status", "active")
    .order("full_name")

  // Get SMS history
  const { data: smsHistory } = await supabase
    .from("broadcast_messages")
    .select("*")
    .eq("organization_id", organization.id)
    .eq("send_sms", true)
    .order("created_at", { ascending: false })
    .limit(20)

  const termiiApiKey = process.env.TERMII_API_KEY
  const termiiSenderId = process.env.TERMII_SENDER_ID
  const smsConfigured = !!termiiApiKey && !!termiiSenderId

  // Check members with valid phone numbers
  const membersWithValidPhone = (members || []).filter((m) => {
    if (!m.phone) return false
    const cleaned = m.phone.replace(/\D/g, "")
    return cleaned.length >= 10
  })

  return (
    <div className="min-h-screen bg-background">
      <CooperativeNav user={user} organization={organization} pendingCount={0} />
      <main className="container mx-auto p-6">
        <div className="mb-6 space-y-3">
          {smsConfigured ? (
            <Alert className="border-green-200 bg-green-50">
              <CheckCircle2 className="h-4 w-4 text-green-600" />
              <AlertDescription className="text-green-800">
                SMS service is configured. {membersWithValidPhone.length} members have valid phone numbers.
              </AlertDescription>
            </Alert>
          ) : (
            <Alert className="border-red-200 bg-red-50">
              <AlertCircle className="h-4 w-4 text-red-600" />
              <AlertDescription className="text-red-800">
                SMS service not configured. Please ensure TERMII_API_KEY and TERMII_SENDER_ID environment variables are
                set in the Vars section.
              </AlertDescription>
            </Alert>
          )}

          {membersWithValidPhone.length === 0 && (members || []).length > 0 && (
            <Alert className="border-yellow-200 bg-yellow-50">
              <AlertCircle className="h-4 w-4 text-yellow-600" />
              <AlertDescription className="text-yellow-800">
                No members have valid phone numbers. Phone numbers must be in format: 08012345678 or +2348012345678
              </AlertDescription>
            </Alert>
          )}
        </div>

        <SMSManager
          organizationId={organization.id}
          organizationName={organization.name}
          members={members || []}
          smsHistory={smsHistory || []}
          senderName={user.user_metadata?.full_name || organization.name}
        />
      </main>
    </div>
  )
}


export default async function FeaturePage(){const actor=await cooperativeActor();if(!actor)redirect('/auth/login');const tier=FeaturePlans[actor.organization.subscription_plan as keyof typeof FeaturePlans]?.tier;if(tier==='standard'||tier==='premium')return SMSPage();const {data:org}=await createAdminClient().from('organizations').select('*').eq('id',actor.organizationId).single();return <div className="min-h-screen"><CooperativeNav organization={org}/><main className="mx-auto p-6"><UpgradeRequired feature="SMS messaging"/></main></div>}
