import { mailboxes } from "@/lib/platform-contact";
import { sendLoginEmail } from "@/lib/notification-email";
import {
  verifiedPlatformActor,
  isTemporaryAuthError,
  PLATFORM_ACCESS_UNAVAILABLE,
} from "@/lib/platform-access";
import {
  cooperativeLoginScope,
  cooperativeMfaSatisfied,
} from "@/lib/cooperative-access";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { isIP } from "node:net";
export async function platformActor() {
  const client = await createClient();
  const {
    data: { user },
    error,
  } = await client.auth.getUser();
  if (isTemporaryAuthError(error)) throw new Error(PLATFORM_ACCESS_UNAVAILABLE);
  if (error) return null;
  return verifiedPlatformActor(client, createAdminClient(), user);
}
export async function cooperativeActor() {
  const s = await createClient();
  const {
    data: { user },
  } = await s.auth.getUser();
  if (!user?.email_confirmed_at) return null;
  const orgScope = await cooperativeLoginScope(s, user);
  if (!orgScope) return null;
  const db = createAdminClient();
  const { data: owner, error: ownerError } = await db
    .from("organization_admins")
    .select("organization_id")
    .eq("user_id", user.id)
    .eq("organization_id", orgScope)
    .eq("status", "active")
    .maybeSingle();
  if (ownerError)
    throw Error("Cooperative access could not be verified. Retry shortly.");
  const { data: staff, error: staffError } = owner
    ? { data: null, error: null }
    : await db
        .from("cooperative_users")
        .select("organization_id")
        .eq("user_id", user.id)
        .eq("role", "admin")
        .eq("organization_id", orgScope)
        .eq("status", "active")
        .maybeSingle();
  if (staffError)
    throw Error("Cooperative access could not be verified. Retry shortly.");
  const orgId = owner?.organization_id || staff?.organization_id;
  if (!orgId || !(await cooperativeMfaSatisfied(s, user))) return null;
  let { data: org, error: orgError } = await db
    .from("organizations")
    .select(
      "id,name,status,subscription_plan,subscription_status,subscription_end_date,scheduled_subscription_plan,scheduled_subscription_start,scheduled_subscription_end",
    )
    .eq("id", orgId)
    .maybeSingle();
  if (orgError) throw Error("Cooperative account could not be loaded");
  if (
    org?.scheduled_subscription_start &&
    Date.parse(org.scheduled_subscription_start) <= Date.now()
  ) {
    const due = await db.rpc("activate_due_cooperative_subscription", {
      p_org: orgId,
    });
    if (due.error) throw Error("Scheduled subscription could not be applied");
    org = due.data;
  }
  return org && ["active", "approved"].includes(org.status)
    ? {
        userId: user.id,
        email: user.email || "",
        name: user.email || "",
        kind: "cooperative" as const,
        organizationId: org.id,
        isOwner: Boolean(owner),
        organization: org,
      }
    : null;
}
export const defaultConsoleSettings = {
  platform_name: "CoovantaOS",
  support_email: mailboxes.support.email,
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
  if (error)
    throw Object.assign(new Error("Console settings unavailable"), {
      code: error.code,
    });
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
    ip_source: isIP(raw)
      ? trusted
        ? "trusted_proxy"
        : "reported_header"
      : "unavailable",
    user_agent: request.headers.get("user-agent")?.slice(0, 512) || null,
  };
}
type Actor = {
  userId: string | null;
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
    if (
      actor &&
      outcome === "success" &&
      ["login.success", "member.login_success", "staff.login_success"].includes(
        event,
      )
    )
      await sendLoginEmail(request, actor, event);
    return !error;
  } catch {
    console.error("Admin activity write failed", { event });
    return false;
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
  if (error)
    throw Object.assign(new Error("Announcements unavailable"), {
      code: error.code,
    });
  return data || [];
}
