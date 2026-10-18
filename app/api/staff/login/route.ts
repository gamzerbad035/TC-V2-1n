import { recordAdminEvent } from "@/lib/console/server";
import { NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { createStaffSession } from "@/lib/staff-auth";
import { allowAuthRequest } from "@/lib/auth-actions";
import { normalizeEmail } from "@/lib/auth-input";
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const email = normalizeEmail(body.email);
    if (
      !email ||
      typeof body.password !== "string" ||
      typeof body.cooperativeId !== "string"
    )
      return NextResponse.json(
        { error: "Invalid credentials" },
        { status: 400 },
      );
    if (!(await allowAuthRequest(`staff-login:${email}`, 10)))
      return NextResponse.json(
        { error: "Too many attempts. Try again later." },
        { status: 429 },
      );
    const admin = createAdminClient();
    const { data: org } = await admin
      .from("organizations")
      .select(
        "id, name, slug, status, subscription_status, subscription_end_date",
      )
      .eq("cooperative_id", body.cooperativeId.trim().toUpperCase())
      .maybeSingle();
    if (
      !org ||
      !["active", "approved"].includes(org.status) ||
      !["active", "trial"].includes(org.subscription_status) ||
      (!org.subscription_end_date || !Number.isFinite(Date.parse(org.subscription_end_date)) || Date.parse(org.subscription_end_date) <= Date.now())
    )
      return NextResponse.json(
        { error: "Invalid credentials or inactive cooperative" },
        { status: 401 },
      );
    const { data: staff } = await admin
      .from("cooperative_users")
      .select("id, user_id, email, full_name, role, status")
      .eq("organization_id", org.id)
      .eq("email", email)
      .eq("status", "active")
      .maybeSingle();
    if (!staff?.user_id)
      return NextResponse.json(
        {
          error:
            "Invalid credentials. Contact your administrator if your account needs setup.",
        },
        { status: 401 },
      );
    const supabase = await createClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password: body.password,
    });
    if (error || data.user?.id !== staff.user_id) {
      if (data.user) await supabase.auth.signOut();
      return NextResponse.json(
        { error: "Invalid credentials" },
        { status: 401 },
      );
    }
    await createStaffSession({
      staffDbId: staff.id,
      staffUserId: staff.user_id,
      email,
      fullName: staff.full_name,
      role: staff.role,
      organizationId: org.id,
      organizationSlug: org.slug,
      organizationName: org.name,
    });
    if (staff.role === "admin")
      await recordAdminEvent(
        request,
        {
          userId: staff.user_id,
          email,
          kind: "cooperative",
          organizationId: org.id,
        },
        "login.success",
        "success",
      );
    return NextResponse.json({
      success: true,
      redirectUrl: "/staff/dashboard",
      role: staff.role,
      staff: { id: staff.id, name: staff.full_name, role: staff.role },
      organization: { id: org.id, name: org.name, slug: org.slug },
    });
  } catch {
    return NextResponse.json(
      { error: "Unable to sign in. Try again later." },
      { status: 503 },
    );
  }
}
