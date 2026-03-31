import { redirect } from "next/navigation"
import { createClient, createAdminClient } from "@/lib/supabase/server"
import { SuperAdminSettingsForm } from "@/components/owner/super-admin-settings-form"
import { SuperAdminManagement } from "@/components/owner/super-admin-management"
import { OwnerNav } from "@/components/owner/owner-nav"

export const dynamic = "force-dynamic"

export default async function SuperAdminSettingsPage() {
  const supabase = await createClient()
  const adminClient = createAdminClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect("/auth/login")

  const { data: superAdmin } = await adminClient.from("super_admins").select("*").eq("user_id", user.id).maybeSingle()

  if (!superAdmin) redirect("/auth/login")

  const { data: systemSettings } = await adminClient.from("system_settings").select("*")

  const { data: organizations } = await adminClient.from("organizations").select("*")
  const pendingOrgs = organizations?.filter((org) => org.status === "pending").length || 0

  const { data: paystackSettings } = await adminClient
    .from("paystack_settings")
    .select("*")
    .is("organization_id", null)
    .maybeSingle()

  return (
    <div className="min-h-screen bg-background">
      <OwnerNav user={user} pendingCount={pendingOrgs} />
      <main className="container mx-auto p-6">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-foreground">Super Admin Settings</h1>
          <p className="text-muted-foreground">Manage system-wide configurations and advanced features</p>
        </div>
        
        {/* Super Admin Management Section */}
        <div className="mb-8">
          <SuperAdminManagement currentUserId={user.id} />
        </div>
        
        <SuperAdminSettingsForm systemSettings={systemSettings || []} paystackSettings={paystackSettings} />
      </main>
    </div>
  )
}
