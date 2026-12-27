import { createHash } from "node:crypto";
import { platformActor, recordAdminEvent } from "@/lib/console/server";
import { createAdminClient } from "@/lib/supabase/server";
import { primaryRegistrationEmail } from "@/lib/cooperative-registration-notifications";
import { pendingSocietyReview, societyType } from "@/lib/cac-registration";
import { sendTrackedNotification } from "@/lib/notification-email";
import { registrationReceipts, readyForCheck } from "@/lib/platform-billing";
import { billingMode, platformInvoices } from "@/lib/platform-invoices";
import { allowAuthRequest } from "@/lib/auth-actions";
const fail = (error: string, status: number) =>
  Response.json({ error }, { status });
export async function POST(req: Request) {
  try {
    const actor = await platformActor();
    if (!actor) return fail("Administrative sign-in required.", 403);
    if (
      !req.headers.get("content-type")?.startsWith("application/json") ||
      req.headers.get("sec-fetch-site") === "cross-site"
    )
      return fail("Invalid request.", 400);
    const { orgId, message } = await req.json();
    if (
      typeof orgId !== "string" ||
      !/^[a-f0-9-]{36}$/i.test(orgId) ||
      typeof message !== "string" ||
      message.trim().length < 10 ||
      message.length > 800
    )
      return fail(
        "Enter a correction request between 10 and 800 characters.",
        400,
      );
    const { data: o, error } = await createAdminClient()
      .from("organizations")
      .select(
        "id,name,status,cooperative_id,registration_type,subscription_plan,approved_by",
      )
      .eq("id", orgId)
      .maybeSingle();
    if (
      error ||
      !o ||
      !societyType(o.registration_type) ||
      (!pendingSocietyReview(o) &&
        !readyForCheck(
          o,
          registrationReceipts(await platformInvoices(), billingMode)(o),
        ))
    )
      return fail("This registration is no longer awaiting review.", 409);
    const email = await primaryRegistrationEmail(o.id);
    if (!email || !(await allowAuthRequest("correction:" + o.id, 3)))
      return fail("Check the primary email and wait before retrying.", 429);
    const hash = createHash("sha256").update(message.trim()).digest("hex");
    if (
      !(await recordAdminEvent(
        req,
        actor,
        "cooperative.correction_requested",
        "info",
        { organizationId: o.id, hash },
      ))
    )
      return fail("Could not record this request.", 503);
    const sent = await sendTrackedNotification({
      key: "correction." + o.id + "." + hash,
      event: "registration.correction",
      org: o.id,
      email,
      title: "Your cooperative registration needs a correction",
      paragraphs: [
        o.name + " · " + o.cooperative_id,
        message.trim(),
        "Your application is still open. Contact CoovantaOS support through the official site with your Cooperative ID for help. Do not email identity numbers, passwords or verification codes.",
      ],
    });
    return sent
      ? Response.json({ success: true })
      : fail("Email delivery could not be confirmed.", 503);
  } catch {
    return fail("Correction request unavailable.", 503);
  }
}
