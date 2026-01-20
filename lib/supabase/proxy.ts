import { createServerClient } from "@supabase/ssr"
import { NextResponse, type NextRequest } from "next/server"
import { jwtVerify } from "jose"

const JWT_SECRET = new TextEncoder().encode(process.env.SUPABASE_JWT_SECRET || "your-secret-key-min-32-chars-long!")

async function getStaffSessionFromRequest(request: NextRequest) {
  const token = request.cookies.get("staff_session")?.value
  if (!token) return null

  try {
    const { payload } = await jwtVerify(token, JWT_SECRET)
    const session = payload as any

    if (session.expiresAt < Date.now()) {
      return null
    }

    return session
  } catch {
    return null
  }
}

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) => supabaseResponse.cookies.set(name, value, options))
        },
      },
    },
  )

  const {
    data: { user },
  } = await supabase.auth.getUser()

  const pathname = request.nextUrl.pathname

  // Public routes - no auth required
  const publicRoutes = [
    "/",
    "/join",
    "/api",
    "/auth/login",
    "/auth/register",
    "/auth/register-org",
    "/auth/forgot-password",
    "/auth/reset-password",
    "/auth/registration-success",
    "/cooperative/staff/login",
  ]

  const isPublicRoute = publicRoutes.some((route) => {
    if (route === "/") return pathname === "/"
    return pathname.startsWith(route)
  })

  if (isPublicRoute) {
    return supabaseResponse
  }

  // Allow login pages for cooperative staff
  const loginPageMatch = pathname.match(/^\/[^/]+\/(admin|loan|audit|account)\/login$/)
  if (loginPageMatch) {
    return supabaseResponse
  }

  if (pathname.startsWith("/member")) {
    return supabaseResponse
  }

  if (pathname.startsWith("/coopeasy")) {
    if (!user) {
      const url = request.nextUrl.clone()
      url.pathname = "/auth/login"
      return NextResponse.redirect(url)
    }

    const { data: coopEasyAdmin } = await supabase
      .from("coopeasy_admins")
      .select("role, status")
      .eq("user_id", user.id)
      .single()

    if (!coopEasyAdmin || coopEasyAdmin.status !== "active") {
      const url = request.nextUrl.clone()
      url.pathname = "/auth/login"
      return NextResponse.redirect(url)
    }

    if (pathname.startsWith("/coopeasy/admin") && coopEasyAdmin.role !== "manager") {
      const url = request.nextUrl.clone()
      url.pathname = "/coopeasy/staff/dashboard"
      return NextResponse.redirect(url)
    }

    return supabaseResponse
  }

  const cooperativeRouteMatch = pathname.match(/^\/([^/]+)\/(admin|staff|loan|audit|account|member)/)
  if (cooperativeRouteMatch) {
    if (pathname.includes("/member")) {
      return supabaseResponse
    }

    const slug = cooperativeRouteMatch[1]
    const rolePrefix = cooperativeRouteMatch[2]

    if (rolePrefix === "loan" || rolePrefix === "audit" || rolePrefix === "account") {
      const staffSession = await getStaffSessionFromRequest(request)

      if (!staffSession) {
        const url = request.nextUrl.clone()
        url.pathname = `/${slug}/${rolePrefix}/login`
        return NextResponse.redirect(url)
      }

      // Verify session matches the current cooperative slug
      if (staffSession.organizationSlug !== slug) {
        const url = request.nextUrl.clone()
        url.pathname = `/${slug}/${rolePrefix}/login`
        url.searchParams.set("error", "Session mismatch")
        return NextResponse.redirect(url)
      }

      // Verify role matches
      const expectedRole = rolePrefix === "loan" ? "loan_officer" : rolePrefix === "audit" ? "auditor" : "accountant"
      if (staffSession.role !== expectedRole) {
        const url = request.nextUrl.clone()
        url.pathname = `/${slug}/${rolePrefix}/login`
        url.searchParams.set("error", "Unauthorized role")
        return NextResponse.redirect(url)
      }

      return supabaseResponse
    }

    // For admin routes, still use Supabase auth
    if (!user) {
      const url = request.nextUrl.clone()
      url.pathname = "/cooperative/staff/login"
      return NextResponse.redirect(url)
    }

    const { data: org } = await supabase
      .from("organizations")
      .select("id, status, subscription_status")
      .eq("slug", slug)
      .single()

    if (!org || (org.status !== "active" && org.status !== "approved" && org.status !== "pending")) {
      const url = request.nextUrl.clone()
      url.pathname = "/cooperative/staff/login"
      url.searchParams.set("error", "Organization not found or inactive")
      return NextResponse.redirect(url)
    }

    if (org.subscription_status !== "active" && org.subscription_status !== "trial") {
      const url = request.nextUrl.clone()
      url.pathname = "/subscription-expired"
      return NextResponse.redirect(url)
    }

    if (rolePrefix === "admin") {
      const { data: coopUser } = await supabase
        .from("cooperative_users")
        .select("role, status")
        .eq("user_id", user!.id)
        .eq("organization_id", org.id)
        .maybeSingle()

      const { data: orgAdmin } = await supabase
        .from("organization_admins")
        .select("*")
        .eq("user_id", user!.id)
        .eq("organization_id", org.id)
        .maybeSingle()

      if ((!coopUser || coopUser.role !== "admin" || coopUser.status !== "active") && !orgAdmin) {
        const url = request.nextUrl.clone()
        url.pathname = "/cooperative/staff/login"
        url.searchParams.set("error", "Unauthorized - Admin access required")
        return NextResponse.redirect(url)
      }
    }

    return supabaseResponse
  }

  if (pathname.startsWith("/auth/cooperative") || pathname.startsWith("/auth/super_admin")) {
    if (!user) {
      const url = request.nextUrl.clone()
      url.pathname = "/auth/login"
      return NextResponse.redirect(url)
    }

    if (pathname.startsWith("/auth/cooperative")) {
      const { data: orgAdmin } = await supabase
        .from("organization_admins")
        .select("organization_id")
        .eq("user_id", user.id)
        .single()

      if (orgAdmin) {
        const { data: org } = await supabase
          .from("organizations")
          .select("subscription_status")
          .eq("id", orgAdmin.organization_id)
          .single()

        if (org && org.subscription_status !== "active" && org.subscription_status !== "trial") {
          const url = request.nextUrl.clone()
          url.pathname = "/subscription-expired"
          return NextResponse.redirect(url)
        }
      }
    }

    return supabaseResponse
  }

  return supabaseResponse
}
