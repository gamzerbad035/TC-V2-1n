import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { OwnerNav } from "@/components/owner/owner-nav"
import { StaffManagement } from "@/components/owner/staff-management"

export default async function StaffPage() {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect("/auth/login")

  const { data: superAdmin } = await supabase.from("super_admins").select("*").eq("user_id", user.id).single()
  if (!superAdmin) redirect("/auth/login")

  // Get COOPEASY staff members
  const { data: staff } = await supabase.from("coopeasy_admins").select("*").order("created_at", { ascending: false })

  // Get pending count for nav
  const { count: pendingCount } = await supabase
    .from("organizations")
    .select("*", { count: "exact", head: true })
    .eq("status", "pending")

  return (
    <div className="min-h-screen bg-background">
      <OwnerNav user={user} pendingCount={pendingCount || 0} />

      <main className="container mx-auto p-6">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-foreground">Staff Management</h1>
          <p className="text-muted-foreground">Manage COOPEASY internal staff and their roles</p>
        </div>

        <StaffManagement staff={staff || []} currentUserId={user.id} />
      </main>
    </div>
  )
}
