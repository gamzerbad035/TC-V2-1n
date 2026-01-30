import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { OrgNav } from "@/components/org/org-nav"
import { CooperativeSavingsProgramsManager } from "@/components/cooperative/cooperative-savings-programs-manager"

export default async function CooperativeSavingsProgramsPage() {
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

  return (
    <div className="min-h-screen bg-background">
      <OrgNav user={user} organization={organization} />

      <main className="container mx-auto p-6">
        <CooperativeSavingsProgramsManager />
      </main>
    </div>
  )
}
