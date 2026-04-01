import { Metadata } from "next"
import { redirect } from "next/navigation"
import { getCooperativeSession } from "@/lib/cooperative-auth"
import { EnrollmentsManager } from "@/components/cooperative/enrollments-manager"

export const metadata: Metadata = {
  title: "Member Enrollments - TrustCoop",
  description: "View and manage member savings program enrollments",
}

export default async function EnrollmentsPage() {
  const session = await getCooperativeSession()

  if (!session) {
    redirect("/auth/cooperative/login")
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Member Enrollments</h1>
        <p className="text-gray-600 mt-2">Track and manage member savings program enrollments and contributions</p>
      </div>

      <EnrollmentsManager />
    </div>
  )
}
