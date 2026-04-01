import { Metadata } from "next"
import { redirect } from "next/navigation"
import { getAdminSession } from "@/lib/admin-auth"
import { NewMemberForm } from "@/components/cooperative/new-member-form"

export const metadata: Metadata = {
  title: "Add New Member | TrustCoop",
  description: "Manually create and add a new member to your cooperative",
}

export default async function NewMemberPage() {
  const session = await getAdminSession()

  if (!session) {
    redirect("/auth/cooperative/login")
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Add New Member</h1>
        <p className="text-gray-600 mt-2">Create and register a new member account manually</p>
      </div>

      <NewMemberForm organizationId={session.organizationId} />
    </div>
  )
}
