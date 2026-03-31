import { createAdminClient } from "@/lib/supabase/server"
import { createClient } from "@/lib/supabase/server"
import { redirect } from "next/navigation"
import { MemberEditForm } from "@/components/org/member-edit-form"

export const dynamic = "force-dynamic"

interface PageProps {
  params: Promise<{ id: string }>
}

export default async function MemberEditPage({ params }: PageProps) {
  const { id } = await params
  const supabase = await createClient()
  const adminClient = createAdminClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect("/auth/cooperative")

  const { data: admin } = await adminClient
    .from("organization_admins")
    .select("organization_id")
    .eq("user_id", user.id)
    .maybeSingle()

  if (!admin?.organization_id) redirect("/auth/cooperative")

  const { data: member } = await adminClient
    .from("members")
    .select("*")
    .eq("id", id)
    .eq("organization_id", admin.organization_id)
    .maybeSingle()

  if (!member) {
    redirect("/auth/cooperative/members")
  }

  return (
    <div className="container mx-auto py-8 px-4 max-w-4xl">
      <MemberEditForm member={member} organizationId={admin.organization_id} />
    </div>
  )
}
