import { Suspense } from "react"
import { createServerClient } from "@/lib/supabase/server"
import { redirect } from "next/navigation"
import { CustomFieldsManager } from "@/components/cooperative/custom-fields-manager"

export default async function CustomFieldsPage() {
  const supabase = await createServerClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect("/auth/login")
  }

  // Get organization
  const { data: adminData } = await supabase
    .from("organization_admins")
    .select("organization_id, organizations(*)")
    .eq("user_id", user.id)
    .single()

  if (!adminData) {
    redirect("/auth/login")
  }

  const organization = adminData.organizations as any

  // Get custom fields
  const { data: customFields } = await supabase
    .from("custom_member_fields")
    .select("*")
    .eq("organization_id", organization.id)
    .order("display_order", { ascending: true })

  return (
    <div className="container mx-auto p-6 max-w-7xl">
      <div className="mb-6">
        <h1 className="text-3xl font-bold">Custom Member Fields</h1>
        <p className="text-muted-foreground mt-2">
          Define custom fields to collect additional information from your members
        </p>
      </div>

      <Suspense fallback={<div>Loading...</div>}>
        <CustomFieldsManager organizationId={organization.id} initialFields={customFields || []} />
      </Suspense>
    </div>
  )
}
