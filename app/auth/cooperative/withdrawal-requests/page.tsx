import { redirect } from "next/navigation"
import { createClient, createAdminClient } from "@/lib/supabase/server"
import { CooperativeNav } from "@/components/cooperative/cooperative-nav"
import { WithdrawalRequestsManager } from "@/components/cooperative/withdrawal-requests-manager"

export const dynamic = "force-dynamic"

export default async function WithdrawalRequestsPage() {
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

  return (
    <div className="min-h-screen bg-background">
      <CooperativeNav user={user} organization={organization} pendingCount={0} />
      <main className="container mx-auto p-6">
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-foreground">Withdrawal Requests</h1>
          <p className="text-muted-foreground">Review and process member withdrawal requests from savings</p>
        </div>
        <WithdrawalRequestsManager 
          organizationId={organization.id} 
          cooperativeBankDetails={{
            manual_account_name: organization.manual_account_name,
            manual_account_number: organization.manual_account_number,
            manual_bank_name: organization.manual_bank_name,
            manual_bank_code: organization.manual_bank_code,
          }}
        />
      </main>
    </div>
  )
}
