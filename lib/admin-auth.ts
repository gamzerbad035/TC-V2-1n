import { createClient, createAdminClient } from "@/lib/supabase/server"
import { redirect } from "next/navigation"

interface AdminSession {
  userId: string
  organizationId: string
  fullName: string
  email: string
  role: string
}

/**
 * Get the current admin session for cooperative admin users
 * Redirects to login if not authenticated
 */
export async function getAdminSession(): Promise<AdminSession> {
  const supabase = await createClient()
  // Use admin client so RLS never blocks the role lookup for an already-authenticated user
  const adminClient = createAdminClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect("/auth/login")
  }

  // Get admin info and organization using service-role client to bypass RLS
  let { data: admin } = await adminClient
    .from("organization_admins")
    .select("*, organizations(name)")
    .eq("user_id", user.id).eq("status", "active")
    .maybeSingle()

  if (!admin) {
    const { data: staff } = await adminClient.from("cooperative_users").select("*").eq("user_id", user.id).eq("role", "admin").eq("status", "active").maybeSingle()
    admin = staff
  }
  if (!admin || !admin.organization_id) {
    redirect("/auth/login")
  }

  return {
    userId: user.id,
    organizationId: admin.organization_id,
    fullName: user.user_metadata?.full_name || user.email?.split("@")[0] || "Admin",
    email: user.email || "",
    role: admin.role || "admin",
  }
}

