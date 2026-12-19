import { staffSubscriptionActive } from "@/lib/staff-permissions";
import { recordAdminEvent } from "@/lib/console/server";
import { createAdminClient } from "@/lib/supabase/server";
import { staffOwner } from "@/lib/staff-owner";
import { memberNotice, smsPhone } from "@/lib/sms-policy";
import { sendMemberTexts } from "@/lib/sms";
import { allowAuthRequest } from "@/lib/auth-actions";

export const maxDuration = 120;
const fail = (error: string, status = 400) =>
  Response.json({ error, success: false }, { status });
export async function POST(request: Request) {
  try {
    const actor = await staffOwner();
    if (!actor) return fail("Cooperative owner required.", 401);
    if (!staffSubscriptionActive(actor.organization))
      return fail("An active Standard or Premium plan is required.", 403);
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") return fail("Invalid SMS request.");
    const {
      organizationId: org,
      memberIds,
      title,
      message,
      requestId,
      phones,
    } = body;
    if (org !== actor.organizationId) return fail("Organization mismatch", 403);
    if (
      typeof requestId !== "string" ||
      !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(requestId) ||
      typeof message !== "string" ||
      !message.trim() ||
      message.length > 640 ||
      typeof title !== "string" ||
      title.length > 120 ||
      !Array.isArray(memberIds) ||
      !memberIds.length ||
      memberIds.length > 500 ||
      memberIds.some(
        (id) => typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id),
      ) ||
      new Set(memberIds).size !== memberIds.length ||
      !Array.isArray(phones) ||
      phones.length !== memberIds.length ||
      body.manualPhones ||
      body.sendToAll
    )
      return fail("Select up to 500 members and enter a valid service notice.");
    if (!(await allowAuthRequest("member-notice:" + org, 20)))
      return fail("Too many requests. Try again later.", 429);
    // Only active members in this cooperative. Compare against the reviewed numbers before charging.
    const db = createAdminClient(),
      current = new Map<string, string>();
    for (let i = 0; i < memberIds.length; i += 80) {
      const { data, error } = await db
        .from("members")
        .select("id,phone")
        .eq("organization_id", org)
        .in("status", ["active", "approved"])
        .in("id", memberIds.slice(i, i + 80));
      if (error)
        return fail("Unable to check recipients. Please try again.", 503);
      for (const m of data ?? []) current.set(m.id, smsPhone(m.phone));
    }
    const targets: string[] = memberIds.map((id) => current.get(id) || "");
    const text = memberNotice(actor.organization.name, message);
    if (targets.some((p, i) => !p || p !== phones[i]) || body.preview !== text)
      return fail(
        "Member details or the notice changed. Refresh and review again.",
        409,
      );
    const recipients = [...new Set(targets)];
    const key = "notice-" + requestId;
    const result = await sendMemberTexts({
      org,
      key,
      phones: recipients,
      message: text,
    });
    if ("error" in result) return fail(result.error!, result.status);
    const { accepted, rejected, unknown, tracking } = result;
    const historySaved = await recordAdminEvent(
      request,
      actor,
      "sms.dispatch",
      accepted ? "success" : unknown ? "info" : "failure",
      {
        dispatch_key: key,
        title: title.trim() || "Member notice",
        message: text,
        status: accepted
          ? accepted === recipients.length
            ? "accepted"
            : "partial"
          : unknown
            ? "unconfirmed"
            : "failed",
        target_audience: recipients.length + " recipient(s)",
        accepted_count: accepted,
        failed_count: rejected,
        unconfirmed_count: unknown,
      },
    );
    return Response.json({
      success: accepted > 0,
      historySaved,
      recipientCount: accepted,
      failedCount: rejected,
      message: [
        accepted + " accepted",
        rejected + " failed",
        unknown
          ? unknown + " unconfirmed. Check history before sending again."
          : "",
        !tracking || !historySaved
          ? "Tracking incomplete. Do not resend. Contact support."
          : "",
      ]
        .filter(Boolean)
        .join(" · "),
    });
  } catch {
    return fail(
      "Unable to confirm this request. Check SMS history before retrying.",
      503,
    );
  }
}
