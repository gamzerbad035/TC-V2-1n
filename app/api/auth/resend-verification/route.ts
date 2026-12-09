import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { normalizeEmail, siteUrl } from "@/lib/auth-input";
import { allowAuthRequest } from "@/lib/auth-actions";
import { sendEmail } from "@/lib/email";
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const email = normalizeEmail(body?.email);
    if (!email)
      return NextResponse.json(
        { error: "Valid email required" },
        { status: 400 },
      );
    if (!(await allowAuthRequest(`admin-verification:${email}`, 3)))
      return NextResponse.json(
        { error: "Please wait before requesting another verification email." },
        { status: 429 },
      );
    const admin = createAdminClient();
    const { data: record, error: lookupError } = await admin
      .from("organization_admins")
      .select("user_id")
      .eq("email", email)
      .maybeSingle();
    if (lookupError) throw new Error("Account lookup unavailable");
    if (record?.user_id) {
      const { data: account, error: accountError } =
        await admin.auth.admin.getUserById(record.user_id);
      if (accountError) throw new Error("Account lookup unavailable");
      if (account.user && !account.user.email_confirmed_at) {
        const { data: link, error } = await admin.auth.admin.generateLink({
          type: "magiclink",
          email,
        });
        if (error || !link?.properties?.hashed_token)
          throw new Error("Verification link unavailable");
        const delivery = await sendEmail({
          to: email,
          subject: "Verify your CoovantaOS email",
          html: `<p><a href="${siteUrl()}/auth/confirm?token_hash=${encodeURIComponent(link.properties.hashed_token)}">Verify your email address</a></p>`,
        });
        if (!delivery.success) throw new Error("Email delivery unavailable");
      }
    }
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "Try again later" }, { status: 503 });
  }
}
