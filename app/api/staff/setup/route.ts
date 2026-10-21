import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { clearStaffSession } from "@/lib/staff-auth";
import { allowAuthRequest } from "@/lib/auth-actions";
export async function POST(request: Request) {
  try {
    const { token_hash, type } = await request.json();
    if (
      typeof token_hash !== "string" ||
      token_hash.length < 20 ||
      token_hash.length > 512 ||
      !["invite", "recovery"].includes(type)
    )
      return NextResponse.json(
        {
          error:
            "Invalid setup link. Ask your cooperative owner for a new setup email.",
        },
        { status: 400 },
      );
    if (!(await allowAuthRequest(`staff-setup:${token_hash.slice(0, 16)}`, 5)))
      return NextResponse.json(
        { error: "Please wait before trying this link again." },
        { status: 429 },
      );
    const { error } = await (
      await createClient()
    ).auth.verifyOtp({ token_hash, type });
    if (error)
      return NextResponse.json(
        {
          error:
            "This setup link is invalid or has expired. Ask your cooperative owner to resend it.",
        },
        { status: 400 },
      );
    await clearStaffSession();
    return NextResponse.json({
      success: true,
      redirectTo: "/auth/reset-password?portal=staff",
    });
  } catch {
    return NextResponse.json(
      { error: "Staff setup is temporarily unavailable. Please retry." },
      { status: 503 },
    );
  }
}
