import { requestTenant } from "@/lib/tenant-host";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { allowAuthRequest, sendMemberAction } from "@/lib/auth-actions";
import { normalizeEmail } from "@/lib/auth-input";
export async function POST(request: Request) {
  try {
    const tenant = await requestTenant(request);
    const { email: input, memberId } = await request.json();
    const email = normalizeEmail(input);
    if (
      !email ||
      typeof memberId !== "string" ||
      !memberId.trim() ||
      memberId.length > 100
    )
      return NextResponse.json(
        { error: "Email and Member ID are required" },
        { status: 400 },
      );
    if (!(await allowAuthRequest(`member-verification:${email}`, 3)))
      return NextResponse.json(
        { error: "Please wait before requesting another verification email." },
        { status: 429 },
      );
    {
      const { data, error } = await createAdminClient()
        .from("members")
        .select(
          "id, email, full_name, auth_version, email_verified, password_changed, status, organization_id",
        )
        .eq("email", email)
        .eq("member_id", memberId.trim().toUpperCase())
        .maybeSingle();
      if (error) throw new Error("Account lookup unavailable");
      if (data && (!tenant || data.organization_id === tenant.id) && !data.email_verified) {
        if (
          data.password_changed === false &&
          ["active", "approved"].includes(data.status)
        ) {
          const { data: org, error: orgError } = await createAdminClient()
            .from("organizations")
            .select("name")
            .eq("id", data.organization_id)
            .single();
          if (orgError || !org)
            throw new Error("Cooperative lookup unavailable");
          await sendMemberAction(data, "reset", {
            cooperativeName: org.name,
            memberId: memberId.trim().toUpperCase(),
          });
        } else await sendMemberAction(data, "verify");
      }
    }
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "Try again later" }, { status: 503 });
  }
}

