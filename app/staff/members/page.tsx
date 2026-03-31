import { redirect } from "next/navigation"
import { getStaffSession } from "@/lib/staff-auth"
import { createAdminClient } from "@/lib/supabase/server"
import { StaffNav } from "@/components/staff/staff-nav"
import { StaffMembersList } from "@/components/staff/staff-members-list"

export const dynamic = "force-dynamic"

export default async function StaffMembersPage() {
  const session = await getStaffSession()

  if (!session) {
    redirect("/staff/login")
  }

  const adminClient = createAdminClient()

  // Get members
  const { data: members } = await adminClient
    .from("members")
    .select(`
      *,
      member_wallets (balance)
    `)
    .eq("organization_id", session.organizationId)
    .order("created_at", { ascending: false })

  return (
    <div className="min-h-screen bg-gray-50">
      <StaffNav
        staffName={session.fullName}
        staffEmail={session.email}
        staffRole={session.role}
        organizationName={session.organizationName}
      />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-gray-900">Members</h1>
          <p className="text-gray-600 mt-1">View and manage cooperative members</p>
        </div>

        <StaffMembersList members={members || []} />
      </main>
    </div>
  )
}
