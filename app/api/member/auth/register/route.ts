import { enrolment, blocked, reply } from "@/lib/enrolment";
import { photo } from "@/lib/credential-photo";
import { applicationForm } from "@/lib/membership-form";
import { hasSameRequestOrigin } from "@/lib/request-origin";
import { requestTenant } from "@/lib/tenant-host";
import { guardTurnstile } from "@/lib/turnstile";
import { allowAuthRequest, sendMemberAction } from "@/lib/auth-actions";
import { normalizeEmail, validPassword } from "@/lib/auth-input";
import { type NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import bcrypt from "bcryptjs";
import { sendActivitySMS } from "@/lib/activity-sms";

export async function POST(request: NextRequest) {
  try {
    const tenant = await requestTenant(request);
    if (
      !request.headers.get("origin") ||
      !hasSameRequestOrigin(request) ||
      process.env.VERCEL_ENV === "preview"
    )
      return reply({ error: "Submit on your cooperative’s live portal." }, 403);
    if (
      !request.headers.get("content-type")?.startsWith("multipart/form-data") ||
      Number(request.headers.get("content-length")) > 4250000
    )
      return reply(
        {
          error:
            "Complete the new application and attach all three photos. The total limit is 4 MB.",
        },
        400,
      );
    const form = await request.formData();
    const body = Object.fromEntries(form.entries()) as Record<string, any>;
    const parsed = applicationForm.safeParse(body);
    if (!parsed.success)
      return reply(
        {
          error:
            "Check " +
            parsed.error.issues[0].path.join(" ").replaceAll("_", " ") +
            " and complete every required field.",
        },
        400,
      );
    if (body.consent !== "yes")
      return reply(
        { error: "Please confirm the application and manual identity review." },
        400,
      );
    const botError = await guardTurnstile(
      request,
      body.turnstileToken,
      "signup",
    );
    if (botError) return botError;
    const {
      organizationId,
      registrationId,
      firstName,
      lastName,
      phone,
      password,
    } = body;
    const email = normalizeEmail(body.email);
    if (tenant && organizationId !== tenant.id)
      return NextResponse.json(
        { error: "Use the registration link from this cooperative." },
        { status: 403 },
      );

    if (
      !organizationId ||
      !firstName ||
      !lastName ||
      !email ||
      !phone ||
      !password
    ) {
      return NextResponse.json(
        { error: "All fields are required" },
        { status: 400 },
      );
    }

    if (!validPassword(password)) {
      return NextResponse.json(
        {
          error:
            "Use 8–72 characters with uppercase, lowercase, a number and a symbol",
        },
        { status: 400 },
      );
    }

    if (
      ![firstName, lastName, phone, registrationId].every(
        (v) => typeof v === "string" && v.trim().length > 0 && v.length < 200,
      )
    )
      return NextResponse.json(
        { error: "Invalid registration details" },
        { status: 400 },
      );
    if (!(await allowAuthRequest(`member-register:${email}`, 3)))
      return NextResponse.json(
        { error: "Too many registration attempts. Try again later." },
        { status: 429 },
      );
    const supabase = createAdminClient();

    // Verify organization exists and is active
    const { data: org } = await supabase
      .from("organizations")
      .select(
        "id, name, cooperative_id, member_registration_id, subscription_status, subscription_end_date, status, phone, email, notification_email, notification_phone, email_alerts_enabled, sms_alerts_enabled",
      )
      .eq("id", organizationId)
      .maybeSingle();

    if (!org) {
      return NextResponse.json(
        { error: "Invalid cooperative. Please use a valid registration link." },
        { status: 400 },
      );
    }

    if (org.status !== "active" && org.status !== "approved") {
      return NextResponse.json(
        { error: "This cooperative is not currently accepting new members." },
        { status: 400 },
      );
    }

    if (
      org.member_registration_id !== registrationId.trim().toUpperCase() ||
      !["active", "trial"].includes(org.subscription_status) ||
      !org.subscription_end_date ||
      !Number.isFinite(Date.parse(org.subscription_end_date)) ||
      Date.parse(org.subscription_end_date) <= Date.now()
    )
      return NextResponse.json(
        { error: "Invalid registration link or inactive subscription" },
        { status: 403 },
      );
    // Check if email already exists in this cooperative
    const { data: existingMember } = await supabase
      .from("members")
      .select("id")
      .eq("organization_id", organizationId)
      .eq("email", email.toLowerCase())
      .maybeSingle();

    if (existingMember) {
      return NextResponse.json(
        { error: "This email is already registered with this cooperative." },
        { status: 400 },
      );
    }

    const policy = await enrolment(organizationId);
    if (!policy?.ready) return reply({ error: blocked }, 409);
    if (
      policy.bvn
        ? body.bvnConsent !== "yes" ||
          typeof body.bvn !== "string" ||
          !/^\d{11}$/.test(body.bvn)
        : form.has("bvn")
    )
      return reply(
        { error: "Check the current BVN requirement and consent." },
        400,
      );
    let portrait, selfie, document;
    try {
      const photos = ["portrait", "selfie", "document"].map((k) => form.get(k));
      if (
        photos.reduce(
          (a, x) => a + (x && typeof x !== "string" ? x.size : 0),
          0,
        ) > 4000000
      )
        throw Error();
      portrait = await photo(photos[0], true);
      selfie = await photo(photos[1]);
      document = await photo(photos[2]);
      if (
        selfie === document ||
        (await photo(photos[2], true)) === portrait ||
        (await photo(photos[1], true)) === portrait
      )
        return reply(
          {
            error:
              "Use three different photos for your portrait, selfie and ID.",
          },
          400,
        );
    } catch {
      return reply(
        {
          error:
            "Choose three clear JPG, PNG or WebP images at least 240 pixels on each side. Maximum 2 MB each and 4 MB combined.",
        },
        400,
      );
    }
    const { data: member, error: memberError } = await supabase.rpc(
      "submit_membership",
      {
        p_org: organizationId,
        p_registration: registrationId.trim().toUpperCase(),
        p_form: parsed.data,
        p_hash: await bcrypt.hash(password, 12),
        p_portrait: portrait,
        p_selfie: selfie,
        p_document: document,
        p_bvn: policy.bvn ? body.bvn : null,
      },
    );
    if (
      memberError?.code === "P0001" &&
      /free trial includes|Member limit reached/.test(memberError.message)
    )
      return NextResponse.json(
        { error: memberError.message, upgradeRequired: true },
        { status: 403 },
      );
    if (memberError || !member?.id) {
      return NextResponse.json(
        { error: "Failed to create account. Please try again." },
        { status: 500 },
      );
    }

    let verificationEmailSent = false;
    try {
      await sendMemberAction(member, "verify");
      verificationEmailSent = true;
    } catch {
      console.error("Member verification email could not be delivered");
    }

    await sendActivitySMS({
      org: organizationId,
      member: member.id,
      event: "member.registration_review",
      reference: member.member_id,
    }).catch(() => {});
    return NextResponse.json({
      success: true,
      verificationEmailSent,
      memberId: member.member_id,
      message: verificationEmailSent
        ? "Verify your email, then wait for admin approval."
        : "Account created, but email delivery failed. Request a new verification link using your Member ID.",
    });
  } catch (error) {
    console.error("Registration error:", error);
    return NextResponse.json(
      { error: "An error occurred during registration" },
      { status: 500 },
    );
  }
}
