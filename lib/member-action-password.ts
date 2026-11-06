import "server-only";
import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { allowAuthRequest } from "@/lib/auth-actions";
import type { MemberSession } from "@/lib/member-auth";
/** A fresh password check for this request only. Never stores or issues a reusable grant. */
export async function confirmMemberActionPassword(
  session: MemberSession,
  password: unknown,
) {
  if (typeof password !== "string" || !password || password.length > 72)
    return NextResponse.json(
      {
        error: "Enter your current password to confirm this action.",
        code: "PASSWORD_REQUIRED",
      },
      { status: 403 },
    );
  try {
    if (
      !(await allowAuthRequest(
        `member-action:${session.organizationId}:${session.memberId}`,
        30,
      ))
    )
      return NextResponse.json(
        {
          error: "Too many confirmation attempts. Try again in 15 minutes.",
          code: "PASSWORD_RATE_LIMIT",
        },
        { status: 429 },
      );
    const { data: member, error } = await createAdminClient()
      .from("members")
      .select(
        "password_hash,auth_version,status,email_verified,password_changed,locked_until",
      )
      .eq("id", session.memberId)
      .eq("organization_id", session.organizationId)
      .maybeSingle();
    if (error) throw error;
    if (
      !member ||
      !["active", "approved"].includes(member.status) ||
      !member.email_verified ||
      member.password_changed === false ||
      (member.auth_version || 0) !== (session.authVersion || 0)
    )
      return NextResponse.json(
        { error: "Sign in again before confirming this action." },
        { status: 401 },
      );
    if (member.locked_until && Date.parse(member.locked_until) > Date.now())
      return NextResponse.json(
        { error: "Your account is temporarily locked. Try again later." },
        { status: 423 },
      );
    if (
      !member.password_hash ||
      !(await bcrypt.compare(password, member.password_hash))
    )
      return NextResponse.json(
        {
          error: "The password is incorrect. Please try again.",
          code: "PASSWORD_INCORRECT",
        },
        { status: 403 },
      );
    return null;
  } catch {
    return NextResponse.json(
      {
        error:
          "Password confirmation is temporarily unavailable. No action was taken.",
      },
      { status: 503 },
    );
  }
}
