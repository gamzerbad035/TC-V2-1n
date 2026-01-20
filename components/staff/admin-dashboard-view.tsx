import { LoanOfficerDashboard } from "./loan-officer-dashboard-view"

interface AdminDashboardProps {
  organizationId: string
  staffSession: {
    staffDbId: string
    staffUserId: string | null
    email: string
    fullName: string
    role: string
    organizationId: string
    organizationSlug: string
    organizationName: string
  }
}

export function AdminDashboard({ organizationId, staffSession }: AdminDashboardProps) {
  // Admin has full access - show loan officer view by default
  return <LoanOfficerDashboard organizationId={organizationId} staffSession={staffSession} />
}
