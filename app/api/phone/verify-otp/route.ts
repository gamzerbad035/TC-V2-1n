import { NextResponse } from "next/server";
import { verifyOTP } from "@/lib/sms";
import { getMemberSession } from "@/lib/member-auth";
import { createAdminClient } from "@/lib/supabase/server";
import { allowAuthRequest } from "@/lib/auth-actions";
import { cookies } from "next/headers";
import { jwtVerify } from "jose";
import { sessionSecret, SESSION_ISSUER } from "@/lib/session-secret";
export async function POST(request: Request) {
  try {
    const session = await getMemberSession();
    if (!session)
      return NextResponse.json(
        { error: "Member login required" },
        { status: 401 },
      );
    const { pin } = await request.json();
    if (typeof pin !== "string" || !/^\d{6}$/.test(pin))
      return NextResponse.json(
        { error: "Invalid verification code" },
        { status: 400 },
      );
    if (!(await allowAuthRequest(`phone-verify:${session.memberId}`, 10)))
      return NextResponse.json({ error: "Too many attempts" }, { status: 429 });
    const store = await cookies();
    const { payload } = await jwtVerify(
      store.get("phone_challenge")?.value || "",
      sessionSecret("member"),
      {
        issuer: SESSION_ISSUER,
        audience: "phone-verification",
        algorithms: ["HS256"],
      },
    );
    if (
      payload.org !== session.organizationId ||
      payload.memberId !== session.memberId ||
      typeof payload.phone !== "string" ||
      typeof payload.pinId !== "string"
    )
      throw new Error("Invalid challenge");
    const result = await verifyOTP({ pinId: payload.pinId, pin });
    if (!result.success || !result.verified)
      return NextResponse.json(
        { error: "Invalid verification code" },
        { status: 400 },
      );
    const { data, error } = await createAdminClient()
      .from("members")
      .update({
        phone_verified: true,
        phone_verified_at: new Date().toISOString(),
      })
      .eq("id", session.memberId)
      .eq("organization_id", session.organizationId)
      .eq("phone", payload.phone)
      .select("id")
      .maybeSingle();
    store.delete("phone_challenge");
    if (error || !data) throw new Error("Phone changed");
    return NextResponse.json({ success: true, verified: true });
  } catch {
    return NextResponse.json(
      { error: "Verification expired. Request a new code." },
      { status: 400 },
    );
  }
}
