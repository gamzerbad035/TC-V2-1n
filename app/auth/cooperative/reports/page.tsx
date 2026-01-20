import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { OrgNav } from "@/components/org/org-nav"
import { CooperativeReports } from "@/components/cooperative/cooperative-reports"

export default async function CooperativeReportsPage() {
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

  // Fetch all necessary data
  const { data: members } = await supabase.from("members").select("*").eq("organization_id", organization.id)

  const { data: loans } = await supabase.from("loans").select("*").eq("organization_id", organization.id)

  const { data: transactions } = await supabase.from("transactions").select("*").eq("organization_id", organization.id)

  return (
    <div className="min-h-screen bg-background">
      <OrgNav user={user} organization={organization} />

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
        />
      </main>
    </div>
  )
}
