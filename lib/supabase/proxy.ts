import { scopedCookieName, supabaseCookieOptions } from "@/lib/portal-domains";
import { getBrowserAccount } from "@/lib/browser-account";
import {
  loginPortals,
  registrationApis,
  mayContinueSignIn,
} from "@/lib/browser-account-policy";
import { hasSameRequestOrigin } from "@/lib/request-origin";
import {
  verifiedPlatformActor,
  isTemporaryAuthError,
  PLATFORM_LOGIN,
  PLATFORM_ACCESS_UNAVAILABLE,
} from "@/lib/platform-access";
import {
  COOPERATIVE_LOGIN_COOKIE,
  cooperativeLoginScope,
  cooperativeMfaSatisfied,
} from "@/lib/cooperative-access";
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "./server";
import { getMemberSession } from "@/lib/member-auth";
import { getStaffSession } from "@/lib/staff-auth";

const publicCooperativeApis = new Set([
  "/api/cooperative/register",
  "/api/cooperative/subdomain",
  "/api/cooperative/portal-lookup",
  "/api/cooperative/registration-email",
  "/api/cooperative/registration-progress",
  "/api/cooperative/onboarding",
  "/api/cooperative/logout",
  "/api/cooperative/verify",
  "/api/cooperative/forgot-password",
  "/api/cooperative/reset-password",
]);
const publicMemberApis = new Set([
  "/api/member/logout",
  "/api/member/login",
  "/api/member/signup",
  "/api/member/forgot-password",
  "/api/member/auth/login",
  "/api/member/auth/register",
  "/api/member/auth/forgot-password",
  "/api/member/auth/resend-verification",
  "/api/member/auth/account-action",
]);
const publicMemberPages = new Set([
  "/member/login",
  "/member/signup",
  "/member/forgot-password",
  "/member/account-action",
]);
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  response.headers.set("Cache-Control", "private, no-store");
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookieOptions: supabaseCookieOptions(request.headers.get("host") || request.nextUrl.host),
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(items) {
          items.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          response.headers.set("Cache-Control", "private, no-store");
          items.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    },
  );
  const path = request.nextUrl.pathname.replace(/\/+$/, "") || "/";
  const api = path.startsWith("/api/");
  const deny = (
    message = "Authentication required",
    status = 401,
    login = path.startsWith("/auth/super_admin") ||
    path.startsWith("/api/super_admin/") ||
    path.startsWith("/api/admin/")
      ? PLATFORM_LOGIN
      : "/auth/login",
  ) => {
    const target = api
      ? NextResponse.json({ error: message }, { status })
      : status >= 500
        ? new NextResponse(message, {
            status,
            headers: {
              "content-type": "text/plain; charset=utf-8",
              "cache-control": "no-store",
              "retry-after": "5",
            },
          })
        : NextResponse.redirect(new URL(login, request.url));
    response.cookies.getAll().forEach((c) => target.cookies.set(c));
    return target;
  };
  // Reject browser cross-site mutations, while preserving server-to-server webhooks and cron.
  if (api && !["GET", "HEAD", "OPTIONS"].includes(request.method)) {
    if (!hasSameRequestOrigin(request))
      return deny("Invalid request origin", 403);
  }
  // Contact checks serve both applicants and existing wallet holders. Only
  // explicit signup requests belong to the signed-out registration flow.
  const signupContact =
    path === "/api/member/auth/contact" &&
    request.method === "POST" &&
    request.headers.get("content-type")?.startsWith("application/json") &&
    (await request.clone().json().catch(() => null))?.purpose === "signup";
  // Refuse a second sign-in before any endpoint replaces native or portal cookies.
  if (
    request.method === "POST" &&
    (Object.hasOwn(loginPortals, path) ||
      registrationApis.has(path) ||
      signupContact ||
      path === "/api/staff/setup")
  ) {
    try {
      const account = await getBrowserAccount();
      if (account) {
        const body = await request
          .clone()
          .json()
          .catch(() => ({}));
        if (
          !Object.hasOwn(loginPortals, path) ||
          !mayContinueSignIn(account, loginPortals[path], body)
        ) {
          const target = NextResponse.json(
            {
              error:
                "You’re already signed in. Sign out before using another account.",
              code: "ALREADY_SIGNED_IN",
              accountUrl: account.href,
            },
            { status: 409, headers: { "Cache-Control": "private, no-store" } },
          );
          response.cookies.getAll().forEach((c) => target.cookies.set(c));
          return target;
        }
      }
    } catch {
      return deny(
        "Session verification is temporarily unavailable. Please retry.",
        503,
      );
    }
  }
  const memberArea =
    (path.startsWith("/member/") && !publicMemberPages.has(path)) ||
    (path.startsWith("/api/member/") && !publicMemberApis.has(path) && !signupContact);
  const requestedPortal = memberArea
    ? "member"
    : (path.startsWith("/staff/") &&
          !["/staff/login", "/staff/setup"].includes(path)) ||
        (path.startsWith("/api/staff/") &&
          ![
            "/api/staff/login",
            "/api/staff/setup",
            "/api/staff/unified-login",
            "/api/staff/logout",
          ].includes(path))
      ? "staff"
      : (path.startsWith("/auth/super_admin") &&
            path !== "/auth/super_admin/login") ||
          path.startsWith("/api/admin/") ||
          (path.startsWith("/api/super_admin/") &&
            ![
              "/api/super_admin/login",
              "/api/super_admin/verify-mfa",
              "/api/super_admin/logout",
            ].includes(path))
        ? "platform"
        : path.startsWith("/auth/cooperative") ||
            (path.startsWith("/api/cooperative/") &&
              !publicCooperativeApis.has(path))
          ? "cooperative"
          : null;
  if (requestedPortal && path !== "/api/member/wallet/debit") {
    try {
      const account = await getBrowserAccount();
      if (account?.ready && account.portal !== requestedPortal)
        return deny(
          "You’re already signed in to another account. Sign out before switching accounts.",
          403,
          "/account",
        );
    } catch {
      return deny(
        "Session verification is temporarily unavailable. Please retry.",
        503,
      );
    }
  }
  if (memberArea) {
    const session =
      path === "/api/member/wallet/debit" ? null : await getMemberSession();
    if (path === "/api/member/wallet/debit") {
      const staff = await getStaffSession();
      if (!staff || !["admin", "loan_officer"].includes(staff.role))
        return deny("Staff permission required", 403, "/staff/login");
    } else {
      if (!session) return deny("Member login required", 401, "/member/login");
      const accountRoutes = [
        "/member/cooperative-paused",
        "/member/profile",
        "/member/change-password",
        "/api/member/profile",
        "/api/member/session",
        "/api/member/logout",
        "/api/member/change-password",
        "/api/member/auth/change-password",
      ];
      if (!accountRoutes.includes(path)) {
        const { data: subscription, error: subscriptionError } =
          await createAdminClient()
            .from("organizations")
            .select("subscription_status,subscription_end_date")
            .eq("id", session.organizationId)
            .maybeSingle();
        if (subscriptionError || !subscription)
          return deny(
            "Cooperative subscription verification unavailable. Please retry.",
            503,
          );
        if (
          !["trial", "active"].includes(subscription.subscription_status) ||
          !Number.isFinite(
            Date.parse(subscription.subscription_end_date || ""),
          ) ||
          Date.parse(subscription.subscription_end_date) <= Date.now()
        )
          return deny(
            "Your cooperative's subscription needs renewal. Contact your cooperative administrator.",
            403,
            "/member/cooperative-paused",
          );
      }
      if (
        session.requirePasswordChange &&
        ![
          "/member/change-password",
          "/api/member/auth/change-password",
          "/api/member/change-password",
          "/api/member/logout",
          "/api/member/session",
        ].includes(path)
      )
        return deny(
          "Change your temporary password first",
          403,
          "/member/change-password",
        );
    }
    return response;
  }
  const staffArea =
    (path.startsWith("/staff/") &&
      !["/staff/login", "/staff/setup"].includes(path)) ||
    (path.startsWith("/api/staff/") &&
      ![
        "/api/staff/login",
        "/api/staff/setup",
        "/api/staff/unified-login",
        "/api/staff/logout",
      ].includes(path));
  if (staffArea) {
    if (!(await getStaffSession()))
      return deny("Staff login required", 401, "/staff/login");
    return response;
  }
  const superArea =
    (path.startsWith("/auth/super_admin") &&
      path !== "/auth/super_admin/login") ||
    path.startsWith("/api/admin/") ||
    (path.startsWith("/api/super_admin/") &&
      ![
        "/api/super_admin/login",
        "/api/super_admin/verify-mfa",
        "/api/super_admin/logout",
      ].includes(path));
  const cooperativeArea =
    path.startsWith("/auth/cooperative") ||
    (path.startsWith("/api/cooperative/") && !publicCooperativeApis.has(path));
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();
  if ((superArea || cooperativeArea) && isTemporaryAuthError(userError))
    return deny(
      "Session verification is temporarily unavailable. Please retry shortly.",
      503,
    );
  if ((superArea || cooperativeArea) && user && !user.email_confirmed_at)
    return deny("Verify your email before continuing", 403);
  if (superArea) {
    if (!user) return deny();
    try {
      if (!(await verifiedPlatformActor(supabase, createAdminClient(), user)))
        return deny(
          "Active administrator access and completed MFA required",
          403,
        );
    } catch {
      return deny(PLATFORM_ACCESS_UNAVAILABLE, 503);
    }
  }

  if (cooperativeArea) {
    if (!user) return deny();
    const orgScope = await cooperativeLoginScope(
      supabase,
      user,
      request.cookies.get(scopedCookieName(COOPERATIVE_LOGIN_COOKIE, request.headers.get("host") || request.nextUrl.host))?.value,
    );
    if (!orgScope) return deny("Sign in with your Cooperative ID", 401);
    const admin = createAdminClient();
    const { data: owner, error: ownerError } = await admin
      .from("organization_admins")
      .select("organization_id")
      .eq("user_id", user.id)
      .eq("organization_id", orgScope)
      .eq("status", "active")
      .maybeSingle();
    if (ownerError)
      return deny(
        "Cooperative access could not be verified. Retry shortly.",
        503,
      );
    const { data: staff, error: staffError } = owner
      ? { data: null, error: null }
      : await admin
          .from("cooperative_users")
          .select("organization_id")
          .eq("user_id", user.id)
          .eq("role", "admin")
          .eq("organization_id", orgScope)
          .eq("status", "active")
          .maybeSingle();
    if (staffError)
      return deny(
        "Cooperative access could not be verified. Retry shortly.",
        503,
      );
    const organizationId = owner?.organization_id || staff?.organization_id;
    if (!organizationId)
      return deny("Your cooperative access changed. Sign in again.", 401);
    if (!(await cooperativeMfaSatisfied(supabase, user)))
      return deny("Complete two-factor authentication", 403, "/auth/mfa");
    // A submitted tenant can narrow a request, never expand the authenticated scope.
    if (api) {
      const tenantInQuery =
        request.nextUrl.searchParams.get("organizationId") ||
        request.nextUrl.searchParams.get("org_id");
      if (tenantInQuery && tenantInQuery !== organizationId)
        return deny("Organization mismatch", 403);
      if (
        !["GET", "HEAD"].includes(request.method) &&
        request.headers.get("content-type")?.includes("application/json")
      ) {
        try {
          const body = await request.clone().json();
          if (body.organizationId && body.organizationId !== organizationId)
            return deny("Organization mismatch", 403);
          if (body.organization_id && body.organization_id !== organizationId)
            return deny("Organization mismatch", 403);
        } catch {
          return deny("Invalid JSON", 400);
        }
      }
    }
    const resourceMatch = path.match(
      /^\/api\/cooperative\/(members|staff|loan-types|services|savings-programs|savings-requests|withdrawal-requests)\/([0-9a-f-]{36})(?:\/|$)/i,
    );
    if (resourceMatch) {
      const table = (
        {
          members: "members",
          staff: "cooperative_users",
          "loan-types": "loan_types",
          services: "cooperative_services",
          "savings-programs": "savings_programs",
          "savings-requests": "savings_contribution_requests",
          "withdrawal-requests": "withdrawal_requests",
        } as Record<string, string>
      )[resourceMatch[1]];
      const { data: resource } = await admin
        .from(table)
        .select("id")
        .eq("id", resourceMatch[2])
        .eq("organization_id", organizationId)
        .maybeSingle();
      if (!resource) return deny("Resource not found", 404);
    }
    let { data: org, error: orgError } = await admin
      .from("organizations")
      .select(
        "status,subscription_status,subscription_end_date,scheduled_subscription_plan,scheduled_subscription_start",
      )
      .eq("id", organizationId)
      .maybeSingle();
    if (orgError)
      return deny(
        "Cooperative account could not be loaded. Retry shortly.",
        503,
      );
    if (
      org?.scheduled_subscription_start &&
      Date.parse(org.scheduled_subscription_start) <= Date.now()
    ) {
      const due = await admin.rpc("activate_due_cooperative_subscription", {
        p_org: organizationId,
      });
      if (due.error)
        return deny("Scheduled subscription could not be applied", 503);
      org = due.data;
    }
    if (!org || !["active", "approved"].includes(org.status))
      return deny("Cooperative is not active", 403);
    const billing =
      path.includes("/subscription") ||
      ["/auth/cooperative/invoice","/auth/cooperative/inbox","/api/cooperative/inbox"].includes(path) ||
      path === "/api/cooperative/change-subscription";
    if (
      !billing &&
      (!["active", "trial"].includes(org.subscription_status) ||
        !org.subscription_end_date ||
        !Number.isFinite(Date.parse(org.subscription_end_date)) ||
        Date.parse(org.subscription_end_date) <= Date.now())
    )
      return deny(
        "Subscription requires renewal",
        403,
        "/auth/cooperative/subscription",
      );
  }
  if (path.startsWith("/api/upload")) {
    if (!user && !(await getMemberSession()) && !(await getStaffSession()))
      return deny();
  }
  return response;
}
