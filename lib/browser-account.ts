import { ADMIN_INGRESS, ADMIN_WORKER } from "@/lib/admin-gateway";
import { browserAccountHref, currentHost, requiresTenantHost, normalizedAdminHost } from "@/lib/tenant-host";
import { readAuthCookie } from "@/lib/auth-cookie-options";
import { portalSession } from "@/lib/portal-session";
import { cache } from "react";
import { cookies } from "next/headers";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { getMemberSession } from "@/lib/member-auth";
import { getStaffSession } from "@/lib/staff-auth";
import {
  cooperativeLoginScope,
  cooperativeMfaSatisfied,
} from "@/lib/cooperative-access";
import { isTemporaryAuthError } from "@/lib/platform-access";
import type { BrowserAccount } from "@/lib/browser-account-policy";

// This describes verified browser identity, never grants access to a protected resource.
export const getBrowserAccount = cache(
  async (): Promise<BrowserAccount | null> => {
    const jar = await cookies();
    if (await readAuthCookie(jar, "member_session")) {
      const member = await getMemberSession(true, true);
      if (member)
        return {
          portal: "member",
          label: "member",
          ready: true,
          href: member.requirePasswordChange
            ? "/member/change-password"
            : await browserAccountHref(member.organizationId,"member"),
        };
    }
    const client = await createClient();
    const {
      data: { user },
      error,
    } = await client.auth.getUser();
    if (isTemporaryAuthError(error))
      throw Error(
        "Session verification is temporarily unavailable. Please retry.",
      );
    if (!user) return null;
    if (await readAuthCookie(jar, "staff_session")) {
      const staff = await getStaffSession(true);
      if (staff)
        return {
          portal: "staff",
          label: "staff",
          ready: true,
          href: await browserAccountHref(staff.organizationId,"staff"),
        };
    }
    const db = createAdminClient();
    const { data: platform, error: platformError } = await db
      .from("super_admins")
      .select("id")
      .eq("user_id", user.id)
      .eq("status", "active")
      .maybeSingle();
    if (platformError)
      throw Error("Account access could not be verified. Please retry.");
    const email = user.email?.toLowerCase();
    if (platform) {
      const { data, error } =
        await client.auth.mfa.getAuthenticatorAssuranceLevel();
      if (error)
        throw Error("Account verification is temporarily unavailable.");
      const grant = await portalSession("platform");
      const ready = !!user.email_confirmed_at && data?.currentLevel === "aal2" && grant?.payload.userId === user.id;
      const host = await currentHost();
      const destination = host === ADMIN_INGRESS || process.env.ADMIN_ACCESS_MODE === "required"
        ? ADMIN_WORKER : normalizedAdminHost();
      return {
        portal: "platform",
        label: "administrative",
        email,
        ready,
        href: requiresTenantHost(host) ? (destination ? `https://${destination}${ready ? "/" : "/login"}` : "/account") : (ready ? "/auth/super_admin" : "/auth/super_admin/login"),
      };
    }
    const scope = await cooperativeLoginScope(client, user, undefined, true);
    if (scope) {
      const { data: owner, error: ownerError } = await db
        .from("organization_admins")
        .select("id")
        .eq("user_id", user.id)
        .eq("organization_id", scope)
        .eq("status", "active")
        .maybeSingle();
      const { data: org, error: orgError } = await db
        .from("organizations")
        .select("cooperative_id,status")
        .eq("id", scope)
        .maybeSingle();
      if (ownerError || orgError)
        throw Error("Cooperative access could not be verified. Please retry.");
      if (owner && org && ["active", "approved"].includes(org.status)) {
        const ready =
          !!user.email_confirmed_at &&
          (await cooperativeMfaSatisfied(client, user));
        return {
          portal: "cooperative",
          label: "cooperative administrator",
          email,
          ready,
          cooperativeId: org.cooperative_id,
          href: ready ? await browserAccountHref(scope,"cooperative") : "/auth/mfa",
        };
      }
    }
    const { data: pendingStaff, error: staffError } = await db
      .from("cooperative_users")
      .select("id")
      .eq("user_id", user.id)
      .eq("status", "active")
      .limit(1);
    if (staffError)
      throw Error("Staff access could not be verified. Please retry.");
    if (pendingStaff?.length)
      return {
        portal: "staff",
        label: "staff",
        email,
        ready: false,
        href: "/staff/login",
      };
    // A native session without a portal grant must be signed out before switching identities.
    return {
      portal: "native",
      label: "account",
      email,
      ready: false,
      href: "/account",
    };
  },
);
