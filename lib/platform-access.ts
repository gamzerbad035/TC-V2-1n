import { requirePlatformHost } from "@/lib/tenant-host";
import { portalSession } from "@/lib/portal-session";
import type { SupabaseClient, User } from "@supabase/supabase-js";

export const PLATFORM_LOGIN = "/auth/super_admin/login";
export const PLATFORM_ACCESS_UNAVAILABLE =
  "Administrator access could not be verified. Please retry shortly.";

// Authentication failures require sign-in; outages must not masquerade as logout.
export function isTemporaryAuthError(
  error: {
    name?: string;
    status?: number;
  } | null,
) {
  return (
    !!error &&
    error.name !== "AuthSessionMissingError" &&
    error.status !== 400 &&
    error.status !== 401 &&
    error.status !== 403
  );
}

export async function verifiedPlatformActor(
  client: SupabaseClient,
  admin: SupabaseClient,
  user: User | null,
) {
  if (!user?.email_confirmed_at) return null;
  try {
    await requirePlatformHost();
  } catch {
    return null;
  }
  const grant = await portalSession("platform");
  if (!grant || grant.payload.userId !== user.id) return null;
  const [
    { data: owner, error: roleError },
    { data: assurance, error: mfaError },
  ] = await Promise.all([
    admin
      .from("super_admins")
      .select("id,full_name")
      .eq("user_id", user.id)
      .eq("status", "active")
      .eq("role", "super_admin")
      .maybeSingle(),
    client.auth.mfa.getAuthenticatorAssuranceLevel(),
  ]);
  if (roleError || isTemporaryAuthError(mfaError)) {
    console.error("Platform access verification unavailable", {
      roleCode: roleError?.code,
      mfaStatus: mfaError?.status,
    });
    throw new Error(PLATFORM_ACCESS_UNAVAILABLE);
  }
  if (!owner || mfaError || assurance?.currentLevel !== "aal2") return null;
  return {
    user,
    userId: user.id,
    email: user.email || "",
    name: owner.full_name,
    kind: "platform" as const,
    organizationId: null,
  };
}
