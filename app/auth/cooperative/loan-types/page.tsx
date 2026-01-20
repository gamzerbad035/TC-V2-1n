import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { OrgNav } from "@/components/org/org-nav"
import { ProductsServicesManager } from "@/components/cooperative/products-services-manager"

export default async function ProductsServicesPage() {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect("/auth/login")

  const { data: orgAdmin } = await supabase
    .from("organization_admins")
    .select("organization_id")
    .eq("user_id", user.id)
    .maybeSingle()

  let organizationId = orgAdmin?.organization_id

  if (!organizationId) {
    const { data: coopUser } = await supabase
      .from("cooperative_users")
      .select("organization_id")
      .eq("user_id", user.id)
      .in("role", ["admin", "cooperative_admin"])
      .maybeSingle()

    organizationId = coopUser?.organization_id
  }

  if (!organizationId) redirect("/auth/login")

  const { data: organization } = await supabase.from("organizations").select("*").eq("id", organizationId).single()

  if (!organization) redirect("/auth/login")

  const { data: loanTypes } = await supabase
    .from("loan_types")
    .select("*")
    .eq("organization_id", organization.id)
    .order("created_at", { ascending: false })

  const { data: services } = await supabase
    .from("cooperative_services")
    .select("*")
    .eq("organization_id", organization.id)
    .order("created_at", { ascending: false })

  return (
    <div className="min-h-screen bg-background">
      <OrgNav user={user} organization={organization} />

      <main className="container mx-auto p-6">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-foreground">Products & Services</h1>
          <p className="text-muted-foreground">Manage loan products and services offered to your members</p>
        </div>

        <ProductsServicesManager
          loanTypes={loanTypes || []}
          services={services || []}
          organizationId={organization.id}
        />
      </main>
    </div>
  )
}
