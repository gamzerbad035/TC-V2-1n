import { NextResponse } from "next/server";
import { platformActor, recordAdminEvent } from "@/lib/console/server";
import { createAdminClient } from "@/lib/supabase/server";
import { allowAuthRequest } from "@/lib/auth-actions";
import {
  primaryRegistrationEmail,
  sendRegistrationOpened,
  sendConfirmedRegistration,
  sendRegistrationDecision,
} from "@/lib/cooperative-registration-notifications";
export async function POST(request: Request) {
  try {
    const actor = await platformActor();
    if (!actor)
      return NextResponse.json(
        { error: "Platform administrator access with MFA required." },
        { status: 403 },
      );
    const body = await request.json();
    if (
      typeof body.orgId !== "string" ||
      !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(body.orgId)
    )
      return NextResponse.json(
        { error: "Choose a valid cooperative." },
        { status: 400 },
      );
    if (!(await allowAuthRequest(`registration-email:${body.orgId}`, 3)))
      return NextResponse.json(
        { error: "Please wait before sending another account email." },
        { status: 429 },
      );
    const { data: org, error } = await createAdminClient()
      .from("organizations")
      .select(
        "id,name,cooperative_id,status,subscription_plan,approved_at,rejected_at,rejection_reason",
      )
      .eq("id", body.orgId)
      .maybeSingle();
    if (error) throw error;
    if (!org)
      return NextResponse.json(
        { error: "Cooperative not found." },
        { status: 404 },
      );
    const attempt = crypto.randomUUID();
    let sent = false;
    if (org.status === "pending" && org.subscription_plan !== "trial") {
      const delivery = await sendConfirmedRegistration(org.id, attempt);
      if (delivery === null)
        return NextResponse.json(
          {
            error:
              "A confirmed registration payment is required before sending the application receipt.",
          },
          { status: 409 },
        );
      sent = delivery;
    } else if (org.status === "pending") {
      const email = await primaryRegistrationEmail(org.id);
      if (email)
        sent = await sendRegistrationOpened(
          org,
          email,
          org.subscription_plan === "trial",
          attempt,
        );
    } else if (["approved", "active", "rejected"].includes(org.status))
      sent = await sendRegistrationDecision(
        org,
        org.status !== "rejected",
        org.rejection_reason || "",
        false,
        attempt,
      );
    else
      return NextResponse.json(
        {
          error:
            "This account status does not have a registration notification.",
        },
        { status: 409 },
      );
    await recordAdminEvent(
      request,
      { ...actor, organizationId: org.id },
      "registration.email_resent",
      sent ? "success" : "failure",
      { organization_id: org.id, registration_status: org.status },
    );
    return sent
      ? NextResponse.json({
          success: true,
          message:
            "The account notification was sent to the cooperative's primary administrator.",
        })
      : NextResponse.json(
          {
            error:
              "Email could not be sent. Account status has not changed. Please retry later.",
          },
          { status: 503 },
        );
  } catch {
    return NextResponse.json(
      {
        error:
          "Registration email is temporarily unavailable. Account status has not changed.",
      },
      { status: 503 },
    );
  }
}
