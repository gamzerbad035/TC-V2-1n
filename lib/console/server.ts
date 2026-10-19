import {
  validCooperativeLogin,
  cooperativeMfaSatisfied,
} from "@/lib/cooperative-access";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { isIP } from "node:net";
export async function platformActor() {
  const s = await createClient();
  const {
    data: { user },
  } = await s.auth.getUser();
  if (!user?.email_confirmed_at) return null;
  const [{ data: owner }, { data: aal }] = await Promise.all([
    createAdminClient()
      .from("super_admins")
      .select("id,full_name")
      .eq("user_id", user.id)
      .eq("status", "active")
      .maybeSingle(),
    s.auth.mfa.getAuthenticatorAssuranceLevel(),
  ]);
  return owner && aal?.currentLevel === "aal2"
    ? {
        userId: user.id,
        email: user.email || "",
        name: owner.full_name,
        kind: "platform" as const,
        organizationId: null,
      }
    : null;
}
export async function cooperativeActor() {
  const s = await createClient();
  const {
    data: { user },
  } = await s.auth.getUser();
  if (!user?.email_confirmed_at) return null;
  const db = createAdminClient();
  const { data: owner } = await db
    .from("organization_admins")
    .select("organization_id")
    .eq("user_id", user.id)
    .eq("status", "active")
    .maybeSingle();
  const { data: staff } = owner
    ? { data: null }
    : await db
        .from("cooperative_users")
        .select("organization_id")
        .eq("user_id", user.id)
        .eq("role", "admin")
        .eq("status", "active")
        .maybeSingle();
  const orgId = owner?.organization_id || staff?.organization_id;
  if (
    !orgId ||
    !(await validCooperativeLogin(s, user, orgId)) ||
    !(await cooperativeMfaSatisfied(s, user))
  )
    return null;
  const { data: org } = await db
    .from("organizations")
    .select(
      "id,name,status,subscription_plan,subscription_status,subscription_end_date",
    )
    .eq("id", orgId)
    .maybeSingle();
  return org && ["active", "approved"].includes(org.status)
    ? {
        userId: user.id,
        email: user.email || "",
        name: user.email || "",
        kind: "cooperative" as const,
        organizationId: org.id,
        organization: org,
      }
    : null;
}
export const defaultConsoleSettings = {
  platform_name: "TrustCoop",
  support_email: "support@trustcoopapp.com",
  email_broadcasts_enabled: true,
  member_broadcasts_enabled: true,
  maintenance_notice: "",
};
export async function consoleSettings() {
  const { data, error } = await createAdminClient()
    .from("console_settings")
    .select(
      "platform_name,support_email,email_broadcasts_enabled,member_broadcasts_enabled,maintenance_notice",
    )
    .eq("singleton", true)
    .single();
  if (error) throw new Error("Console settings unavailable");
  return data as typeof defaultConsoleSettings;
}
export function requestMetadata(request: Request) {
  const trusted =
    process.env.VERCEL === "1" || process.env.TRUST_PROXY_HEADERS === "true";
  const raw = (
    request.headers.get(
      process.env.VERCEL === "1" ? "x-vercel-forwarded-for" : "x-forwarded-for",
    ) || ""
  )
    .split(",")[0]
    .trim();
  return {
    ip_address: isIP(raw) ? raw : null,
    ip_source: raw
      ? trusted
        ? "trusted_proxy"
        : "reported_header"
      : "unavailable",
    user_agent: request.headers.get("user-agent")?.slice(0, 512) || null,
  };
}
type Actor = {
  userId: string;
  email: string;
  kind: "platform" | "cooperative";
  organizationId: string | null;
};
export async function recordAdminEvent(
  request: Request,
  actor: Actor | null,
  event: string,
  outcome: "success" | "failure" | "info",
  details: Record<string, unknown> = {},
) {
  try {
    const { error } = await createAdminClient()
      .from("admin_access_events")
      .insert({
        user_id: actor?.userId || null,
        actor_email: actor?.email || null,
        actor_kind: actor?.kind || "platform",
        organization_id: actor?.organizationId || null,
        event,
        outcome,
        ...requestMetadata(request),
        details,
      });
    if (error)
      console.error("Admin activity write failed", { code: error.code, event });
  } catch {
    console.error("Admin activity write failed", { event });
  }
}
export async function visibleAnnouncements(
  scope: "platform" | "members",
  organizationId?: string,
) {
  if (scope === "members" && !organizationId) return [];
  let q = createAdminClient()
    .from("console_announcements")
    .select("id,title,message,category,created_at,expires_at")
    .eq("scope", scope)
    .eq("status", "published")
    .or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`)
    .order("created_at", { ascending: false })
    .limit(20);
  if (scope === "members") {
    if (!organizationId) return [];
    q = q.eq("organization_id", organizationId);
  }
  const { data, error } = await q;
  if (error) throw new Error("Announcements unavailable");
  return data || [];
}
