import { redirect } from "next/navigation"
import { createClient, createAdminClient } from "@/lib/supabase/server"
import { CooperativeSettingsForm } from "@/components/cooperative/cooperative-settings-form"
import { CooperativeNav } from "@/components/cooperative/cooperative-nav"

export const dynamic = "force-dynamic"

export default async function CooperativeSettingsPage() {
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
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-foreground">Cooperative Settings</h1>
          <p className="text-muted-foreground">Manage your organization profile, policies, and preferences</p>
        </div>
        <CooperativeSettingsForm organization={organization} />
      </main>
    </div>
  )
}
