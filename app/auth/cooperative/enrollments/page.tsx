import { Metadata } from "next"
import { redirect } from "next/navigation"
import { createClient, createAdminClient } from "@/lib/supabase/server"
import { EnrollmentsManager } from "@/components/cooperative/enrollments-manager"
import { CooperativeNav } from "@/components/cooperative/cooperative-nav"

export const metadata: Metadata = {
  title: "Member Enrollments - CoovantaOS",
  description: "View and manage member savings program enrollments",
}

export const dynamic = "force-dynamic"

export default async function EnrollmentsPage() {
  const supabase = await createClient()
  const adminClient = createAdminClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()
  
  if (!user) {
    redirect("/auth/cooperative/login")
  }

  // Get organization admin and organization details
  const { data: admin } = await adminClient
    .from("organization_admins")
    .select("*, organizations(*)")
    .eq("user_id", user.id)
    .maybeSingle()

  if (!admin?.organizations) {
    redirect("/auth/cooperative/login")
  }

  const org = admin.organizations

  return (
    <div className="min-h-screen bg-background">
      <CooperativeNav user={user} organization={org} />
      
      <main className="container mx-auto p-6">
        <div className="space-y-6">
          <div>
            <h1 className="text-3xl font-bold">Member Enrollments</h1>
            <p className="text-muted-foreground mt-2">Track and manage member savings program enrollments and contributions</p>
          </div>

          <EnrollmentsManager />
        </div>
      </main>
    </div>
  )
}
