import { cooperativeActor } from "@/lib/console/server";
import { redirect } from "next/navigation";

interface AdminSession {
  userId: string;
  organizationId: string;
  fullName: string;
  email: string;
  role: string;
}

/**
 * Get the current admin session for cooperative admin users
 * Redirects to login if not authenticated
 */
export async function getAdminSession(): Promise<AdminSession> {
  const actor = await cooperativeActor();
  if (!actor) redirect("/auth/login");

  return {
    userId: actor.userId,
    organizationId: actor.organizationId,
    fullName: actor.name,
    email: actor.email,
    role: "admin",
  };
}
