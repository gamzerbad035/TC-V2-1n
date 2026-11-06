import { sendRegistrationDecision } from "@/lib/cooperative-registration-notifications";
import { NextResponse } from "next/server";
import { platformActor, requestMetadata } from "@/lib/console/server";
import { createAdminClient } from "@/lib/supabase/server";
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
      p_payment_mode: process.env.PAYSTACK_SECRET_KEY?.startsWith("sk_test_")
        ? "test"
        : "live",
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
    const emailSent = await sendRegistrationDecision(
      org,
      approve,
      notes,
      !!data.refundReviewRequired,
    );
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
