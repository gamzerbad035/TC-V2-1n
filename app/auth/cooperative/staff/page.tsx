import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { OrgNav } from "@/components/org/org-nav"
import { CooperativeStaffManagement } from "@/components/cooperative/cooperative-staff-management"

export default async function CooperativeStaffPage() {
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
      <OrgNav user={user} organization={organization} />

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
