import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { OrgNav } from "@/components/org/org-nav"
import { SMSManager } from "@/components/cooperative/sms-manager"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { CheckCircle2, AlertCircle } from "lucide-react"

export default async function SMSPage() {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect("/auth/login")

  const { data: orgAdmin } = await supabase
    .from("organization_admins")
    .select("organization_id")
    .eq("user_id", user.id)
    .maybeSingle()

  if (!orgAdmin) redirect("/auth/login")

  const { data: organization } = await supabase
    .from("organizations")
    .select("*")
    .eq("id", orgAdmin.organization_id)
    .single()

  if (!organization) redirect("/auth/login")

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
      <OrgNav user={user} organization={organization} />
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
