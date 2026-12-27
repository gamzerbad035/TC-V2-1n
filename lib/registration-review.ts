import {
  societyType,
  evidenceChecks,
  pendingSocietyReview,
} from "@/lib/cac-registration";
import { evidenceSummary, SOCIETY_BUCKET } from "@/lib/cac-storage";
import { recordAdminEvent } from "@/lib/console/server";
import { ensureCooperativeAccount } from "@/lib/cooperative-account-setup";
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
    const { data: current, error: lookup } = await db
      .from("organizations")
      .select("id,status,registration_type,approved_by,subscription_plan")
      .eq("id", body.orgId)
      .maybeSingle();
    if (lookup || !current)
      return NextResponse.json(
        { error: "Application unavailable." },
        { status: 409 },
      );
    const society = societyType(current.registration_type);
    if (society && approve) {
      if (!Object.keys(evidenceChecks).every((k) => body.checks?.[k] === true))
        return NextResponse.json(
          { error: "Confirm all three verification steps." },
          { status: 400 },
        );
      const summary = await evidenceSummary(db, current.id);
      const docs = await db.storage.from(SOCIETY_BUCKET).list(current.id);
      if (
        !summary ||
        docs.error ||
        !society.documents.every((d) =>
          docs.data?.some((f) => f.name === d.kind),
        )
      )
        return NextResponse.json(
          {
            error:
              "The private application files are incomplete. Request correction.",
          },
          { status: 409 },
        );
    }
    if (pendingSocietyReview(current)) {
      const at = new Date().toISOString();
      const logged = await recordAdminEvent(
        request,
        actor,
        "cooperative.trial_review",
        "info",
        {
          organizationId: current.id,
          approve,
          notes: notes.trim(),
          manualChecks: approve,
        },
      );
      if (!logged) throw Error();
      const result = await db
        .from("organizations")
        .update(
          approve
            ? { approved_by: actor.userId, approved_at: at }
            : {
                status: "rejected",
                rejected_at: at,
                rejected_by: actor.userId,
                rejection_reason: notes.trim(),
                approved_at: null,
                approved_by: null,
              },
        )
        .eq("id", current.id)
        .eq("status", "active")
        .eq("approved_by", "system_auto_trial")
        .eq("registration_type", current.registration_type)
        .select(
          "id,name,cooperative_id,status,approved_at,rejected_at,subscription_plan",
        )
        .maybeSingle();
      if (result.error || !result.data)
        return NextResponse.json(
          {
            error:
              "The decision could not be confirmed. Refresh before retrying.",
          },
          { status: 409 },
        );
      const sent = await sendRegistrationDecision(
        { ...result.data, existingTerm: true },
        approve,
        notes,
      );
      return NextResponse.json({
        success: true,
        emailSent: sent,
        message:
          (approve
            ? "Review complete. Subscription dates are unchanged."
            : "Application declined.") +
          (sent ? "" : " Notification email unavailable."),
      });
    }
    const { data, error } = await db.rpc("review_cooperative_registration", {
      p_org: body.orgId,
      p_actor: actor.userId,
      p_approve: approve,
      p_notes: notes.trim(),
      p_metadata: {
        ...requestMetadata(request),
        ...(society && approve
          ? { manualVerification: Object.keys(evidenceChecks) }
          : {}),
      },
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
    if (approve && society)
      await ensureCooperativeAccount(org.id).catch(() => null);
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
