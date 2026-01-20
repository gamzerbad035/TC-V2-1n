import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { OwnerNav } from "@/components/owner/owner-nav"
import { BroadcastManagement } from "@/components/owner/broadcast-management"

export default async function BroadcastsPage() {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect("/auth/login")

  const { data: superAdmin } = await supabase.from("super_admins").select("*").eq("user_id", user.id).single()
  if (!superAdmin) redirect("/auth/login")

  const { data: broadcasts } = await supabase
    .from("broadcast_messages")
    .select("*")
    .eq("is_system_wide", true)
    .order("created_at", { ascending: false })

  const { data: organizations } = await supabase.from("organizations").select("id, name, email")

  const { count: pendingCount } = await supabase
    .from("organizations")
    .select("*", { count: "exact", head: true })
    .eq("status", "pending")

  return (
    <div className="min-h-screen bg-background">
      <OwnerNav user={user} pendingCount={pendingCount || 0} />

      <main className="container mx-auto p-6">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-foreground">Broadcast Messages</h1>
          <p className="text-muted-foreground">Send announcements to all cooperatives</p>
        </div>

        <BroadcastManagement broadcasts={broadcasts || []} organizations={organizations || []} userId={user.id} />
      </main>
    </div>
  )
}
