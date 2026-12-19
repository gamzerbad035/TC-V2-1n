import { NextResponse } from "next/server";
import { smsPhone } from "@/lib/sms-policy";
import { sendOTP } from "@/lib/sms";
import { getMemberSession } from "@/lib/member-auth";
import { createAdminClient } from "@/lib/supabase/server";
import { allowAuthRequest } from "@/lib/auth-actions";
import { cookies } from "next/headers";
import { SignJWT } from "jose";
import { sessionSecret, SESSION_ISSUER } from "@/lib/session-secret";
export async function POST() {
  try {
    const session = await getMemberSession();
    if (!session)
      return NextResponse.json(
        { error: "Member login required" },
        { status: 401 },
      );
    if (!(await allowAuthRequest(`phone:${session.memberId}`, 3)))
      return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    const { data } = await createAdminClient()
      .from("members")
      .select("phone,phone_verified")
      .eq("organization_id", session.organizationId)
      .in("status", ["active", "approved"])
      .eq("id", session.memberId)
      .maybeSingle();
    if (!data?.phone)
      return NextResponse.json(
        { error: "Add your phone number to your profile first" },
        { status: 400 },
      );
    if (data.phone_verified)
      return NextResponse.json(
        { error: "Your phone is already verified." },
        { status: 409 },
      );
    const phone = smsPhone(data.phone);
    if (!phone)
      return NextResponse.json(
        { error: "Save a valid Nigerian mobile number first." },
        { status: 400 },
      );
    if (!(await allowAuthRequest("phone-number:" + phone, 3)))
      return NextResponse.json(
        { error: "Too many requests. Try again later." },
        { status: 429 },
      );
    const result = await sendOTP({ org: session.organizationId, to: phone });
    if ("error" in result)
      return NextResponse.json(
        { error: result.error },
        { status: result.status },
      );
    if (!result.pinId)
      return NextResponse.json(
        { error: "Unable to send verification code" },
        { status: 503 },
      );
    const token = await new SignJWT({
      org: session.organizationId,
      memberId: session.memberId,
      phone: data.phone,
      pinId: result.pinId,
    })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuer(SESSION_ISSUER)
      .setAudience("phone-verification")
      .setExpirationTime("5m")
      .sign(sessionSecret("member"));
    (await cookies()).set("phone_challenge", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/",
      maxAge: 300,
    });
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json(
      { error: "Unable to send verification code" },
      { status: 503 },
    );
  }
}
