import { registrationEmail } from "@/lib/cooperative-registration-email";
import { NextResponse } from "next/server";
import { platformActor, requestMetadata } from "@/lib/console/server";
import { createAdminClient } from "@/lib/supabase/server";
import { sendEmail } from "@/lib/email";
import { siteUrl } from "@/lib/auth-input";
const escape = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
export async function reviewRegistration(request: Request, approve: boolean) {
  try {
    const actor = await platformActor();
    if (!actor)
      return NextResponse.json(
        { error: "Active platform administrator with MFA required" },
        { status: 403 },
      );
    const body = await request.json();
    const notes = approve ? body.reviewNotes : body.reason;
    if (
      typeof body.orgId !== "string" ||
      !/^[a-f0-9-]{36}$/i.test(body.orgId) ||
      typeof notes !== "string" ||
      notes.trim().length < 10 ||
      notes.length > 2000
    )
      return NextResponse.json(
        {
          error:
            "Choose a cooperative and record the background-check decision (10–2000 characters).",
        },
        { status: 400 },
      );
    const db = createAdminClient();
    const { data, error } = await db.rpc("review_cooperative_registration", {
      p_org: body.orgId,
      p_actor: actor.userId,
      p_approve: approve,
      p_notes: notes.trim(),
      p_metadata: requestMetadata(request),
    });
    if (error)
      return NextResponse.json(
        {
          error:
            error.code === "P0001"
              ? error.message
              : "The registration decision could not be saved. Please retry.",
        },
        { status: error.code === "P0001" ? 409 : 503 },
      );
    if (!data?.success || !data.organization)
      return NextResponse.json(
        { error: "The registration decision could not be confirmed." },
        { status: 503 },
      );
    const org = data.organization;
    let emailSent = false;
    try {
      const { data: owner } = await db
        .from("organization_admins")
        .select("email")
        .eq("organization_id", org.id)
        .eq("is_primary", true)
        .single();
      if (owner?.email) {
        const delivery = await sendEmail({
          to: owner.email,
          subject: approve
            ? "TrustCoop registration approved"
            : "TrustCoop registration decision",
          html: registrationEmail(
            approve ? "Your account is ready" : "Application update",
            `<p>${escape(org.name)}</p><p>${approve ? "Your background review is complete and your cooperative has been approved. Your subscription term begins now." : "Your cooperative application was not approved."}</p><p>Cooperative ID: ${escape(org.cooperative_id)}</p>${approve ? `<p><a href="${siteUrl()}/auth/login">Sign in with your Cooperative ID and password</a></p>` : `<p>${escape(notes)}</p>${data.refundReviewRequired ? "<p>Your verified payment requires a separate refund review. No automatic refund has been issued. Contact support@trustcoopapp.com with your payment reference.</p>" : ""}`}`,
          ),
        });
        emailSent = delivery.success;
      }
    } catch {
      console.error("Registration decision email unavailable");
    }
    return NextResponse.json({
      success: true,
      data: org,
      emailSent,
      refundReviewRequired: data.refundReviewRequired,
      message: approve
        ? `Background check approved. The subscription term starts now.${emailSent ? "" : " The notification email could not be sent."}`
        : data.refundReviewRequired
          ? "Application rejected. The payment remains recorded for refund review; no refund has been issued."
          : "Application rejected.",
    });
  } catch {
    return NextResponse.json(
      { error: "Registration review is temporarily unavailable." },
      { status: 503 },
    );
  }
}
