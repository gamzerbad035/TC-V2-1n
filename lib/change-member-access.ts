import { staffOwner } from "@/lib/staff-owner";
import { createAdminClient } from "@/lib/supabase/server";
import { hasSameRequestOrigin } from "@/lib/request-origin";

export function memberAccess(action: "suspend" | "reactivate") {
  return async (
    request: Request,
    { params }: { params: Promise<{ id: string }> },
  ) => {
    const fail = (error: string, status = 403) =>
      Response.json({ error }, { status });
    const owner = await staffOwner();
    const body = await request.json().catch(() => null);
    if (
      !owner ||
      owner.organizationId !== body?.organizationId ||
      !request.headers.get("origin") ||
      !hasSameRequestOrigin(request)
    )
      return fail("Owner access required.");
    const { id } = await params;
    const reason = typeof body?.reason === "string" ? body.reason.trim() : "";
    if (reason.length < 5 || reason.length > 400)
      return fail("Enter a reason of 5 to 400 characters.", 400);
    if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id))
      return fail("Check the member record.", 400);
    const { data, error } = await createAdminClient().rpc(
      "change_member_access",
      {
        p_org: owner.organizationId,
        p_actor: owner.userId,
        p_member: id,
        p_action: action,
        p_reason: reason,
      },
    );
    if (error)
      return fail(
        "Could not confirm the change. Refresh before retrying.",
        503,
      );
    if (data !== true)
      return fail(
        "Refresh the record. Only previously approved, suspended members can be reactivated. Contact support if approval history is missing.",
        409,
      );
    return Response.json({ success: true });
  };
}
