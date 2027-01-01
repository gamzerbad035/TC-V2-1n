import "server-only";
import { memberIdentityState } from "@/lib/member-identity-state";

import { hasSameRequestOrigin } from "@/lib/request-origin";
import { staffOwner } from "@/lib/staff-owner";
import { getMemberSession } from "@/lib/member-auth";
import { createAdminClient } from "@/lib/supabase/server";

const reply = (data: object, status = 200) =>
  Response.json(data, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
const fail = (error: string, status = 400) => reply({ error }, status);
export async function identityRoute(req: Request, role: "member" | "owner") {
  try {
    const member = role === "member" ? await getMemberSession() : null;
    const owner = role === "owner" ? await staffOwner() : null;
    const org = member?.organizationId ?? owner?.organizationId,
      actor = member?.memberId ?? owner?.userId;
    if (
      !org ||
      !actor ||
      member?.requirePasswordChange ||
      (member && !["active", "approved"].includes(member.status))
    )
      return fail("Sign in with an active account.", 403);
    const db = createAdminClient();
    const preview = process.env.VERCEL_ENV === "preview";
    if (req.method === "GET") {
      if (owner) {
        const { data, error } = await db
          .from("member_identity_reviews")
          .select(
            "id,requested_at,method,members!inner(member_id,full_name,organization_id)",
          )
          .eq("organization_id", org)
          .eq("members.organization_id", org)
          .eq("state", "pending")
          .eq("method", "documents")
          .order("requested_at")
          .limit(50);
        if (error || !data) throw Error();
        return reply({
          reviews: data.map((x: any) => ({
            id: x.id,
            requested: x.requested_at,
            method: x.method,

            name: x.members.full_name,
            number: x.members.member_id,
          })),
          preview,
        });
      }
      const decision = await memberIdentityState(db, org, actor);
      return reply({ ...decision, preview });
    }
    if (
      !req.headers.get("origin") ||
      !hasSameRequestOrigin(req) ||
      !req.headers.get("content-type")?.startsWith("application/json")
    )
      return fail("Invalid request.", 403);
    const raw = await req.text();
    if (raw.length > 1200) return fail("Invalid request.");
    const b = JSON.parse(raw);
    const action = b?.action;

    if (owner) {
      if (
        preview ||
        !["retry", "verify"].includes(action) ||
        typeof b.review !== "string" ||
        !/^[0-9a-f-]{36}$/i.test(b.review) ||
        (action === "verify" && (b.matched !== true || b.evidence !== true))
      )
        return fail("Confirm the evidence and membership details first.", 403);
    } else {
      if (
        !["request", "start", "status"].includes(action) ||
        b.consent !== true
      )
        return fail("Confirm the identity check to continue.");
      if (action !== "request")
        return fail("Use manual photo review in My profile.", 409);
      return fail(
        "Send a selfie and photo ID from My profile.",
        preview ? 403 : 410,
      );
    }
    if (preview) return fail("Live reviews are disabled in preview.", 403);
    const { error } = await db.rpc("member_identity_action", {
      p_actor: actor,
      p_org: org,
      p_kind: role,
      p_action: owner ? action : "request",
      p_review: owner ? b.review : null,
      p_session: null,
    });
    if (error)
      return fail(
        error.code === "P0001"
          ? error.message
          : "Could not save this check. Refresh and try again.",
        409,
      );
    return reply({ saved: true });
  } catch {
    return fail(
      "Identity checks are temporarily unavailable. Please try again.",
      503,
    );
  }
}
