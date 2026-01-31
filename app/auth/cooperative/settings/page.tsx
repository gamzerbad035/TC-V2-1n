import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { CooperativeSettingsForm } from "@/components/cooperative/cooperative-settings-form"
import { CooperativeNav } from "@/components/cooperative/cooperative-nav"

export default async function CooperativeSettingsPage() {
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

  // Get pending members count
  const { count: pendingMembers } = await supabase
    .from("members")
    .select("*", { count: "exact", head: true })
    .eq("organization_id", organization.id)
    .eq("status", "pending")

  return (
    <div className="min-h-screen bg-background">
      <CooperativeNav user={user} organization={organization} pendingCount={pendingMembers || 0} />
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
