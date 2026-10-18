import { getMemberSession as getSignedSession, createMemberSession, destroyMemberSession } from "@/lib/member-auth"
import { createAdminClient } from "@/lib/supabase/server"
export { createMemberSession }
export const clearMemberSession = destroyMemberSession
export async function getMemberSession() {
  const session = await getSignedSession()
  return session ? { ...session, memberDbId: session.memberId } : null
}
export async function getMemberFromSession() {
  const session = await getSignedSession()
  if (!session) return null
  const { data } = await createAdminClient().from("members").select("id, member_id, full_name, email, organization_id, status")
    .eq("id", session.memberId).eq("organization_id", session.organizationId).maybeSingle()
  return data
}
