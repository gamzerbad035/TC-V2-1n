import { staffOwner } from "@/lib/staff-owner";
import { createAdminClient } from "@/lib/supabase/server";
import { hasSameRequestOrigin } from "@/lib/request-origin";
import { reply } from "@/lib/enrolment";
import { sendActivitySMS } from "@/lib/activity-sms";
import { allowAuthRequest } from "@/lib/auth-actions";
export function applicationReview(action: "view" | "approve" | "reject") {
  return async (
    req: Request,
    { params }: { params: Promise<{ id: string }> },
  ) => {
    if (
      !req.headers.get("origin") ||
      !hasSameRequestOrigin(req) ||
      process.env.VERCEL_ENV === "preview"
    )
      return reply(
        { error: "Open this record on your cooperative portal." },
        403,
      );
    const a = await staffOwner(),
      { id } = await params;
    const b = await req.json().catch(() => null);
    if (
      !a ||
      b?.organizationId !== a.organizationId ||
      !/^[0-9a-f-]{36}$/i.test(id)
    )
      return reply({ error: "Owner access required." }, 403);
    const scope = { p_org: a.organizationId, p_actor: a.userId, p_member: id };
    const db = createAdminClient();
    if (action === "view") {
      const reveal = b.reveal === true;
      if (
        reveal &&
        (!b.confirmed ||
          !(await allowAuthRequest("bvn-review:" + a.userId, 20)))
      )
        return reply({ error: "Confirm the purpose or try again later." }, 403);
      const { data, error } = await db.rpc("open_application", {
        ...scope,
        p_reveal: reveal,
      });
      return error
        ? reply(
            { error: "Review unavailable. Check your access and refresh." },
            409,
          )
        : reply({ application: data });
    }
    const reason = typeof b.reason === "string" ? b.reason.trim() : "";
    if (
      b.reviewed !== true ||
      (action === "reject" && (reason.length < 5 || reason.length > 400))
    )
      return reply(
        { error: "Review the application and confirm your decision." },
        400,
      );
    const { data, error } = await db.rpc("decide_membership", {
      ...scope,
      p_approve: action === "approve",
      p_reason: action === "reject" ? reason : null,
    });
    if (error || data !== true)
      return reply(
        {
          error:
            error?.code === "P0001" &&
            /^(Open and review|The member must|Complete live|A different administrator|Give a rejection)/.test(
              error.message,
            )
              ? error.message
              : "This application changed or the decision could not be recorded. Refresh before retrying.",
        },
        409,
      );
    if (action === "approve")
      await sendActivitySMS({
        org: a.organizationId,
        member: id,
        event: "member.approved",
        reference: id,
      }).catch(() => {});
    return reply({ success: true });
  };
}
