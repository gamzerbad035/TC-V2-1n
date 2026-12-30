import "server-only";

import { hasSameRequestOrigin } from "@/lib/request-origin";
import { staffOwner } from "@/lib/staff-owner";
import { getMemberSession } from "@/lib/member-auth";
import { createAdminClient } from "@/lib/supabase/server";
import { allowAuthRequest } from "@/lib/auth-actions";
import { ninjaClient } from "@/lib/ninja-server.mjs";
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
    const provider = ninjaClient();
    const live = provider && !provider.sandbox ? provider : null;
    const attempts = () =>
      db
        .from("ninja_member_attempts")
        .select("id,session_id,flow_id,expires_at,state,started_at")
        .eq("organization_id", org)
        .eq("member_id", actor)
        .order("started_at", { ascending: false })
        .limit(1)
        .maybeSingle();
    async function onlineAllowed() {
      if (!live || !member) return false;
      const { data, error } = await db
        .from("organizations")
        .select(
          "subscription_plan,subscription_status,status,subscription_end_date",
        )
        .eq("id", org)
        .single();
      return (
        !error &&
        data &&
        ["approved", "active"].includes(data.status) &&
        data.subscription_status === "active" &&
        Date.parse(data.subscription_end_date) > Date.now() &&
        /^(standard|premium)_(monthly|annual)$/.test(data.subscription_plan)
      );
    }
    const preview = process.env.VERCEL_ENV === "preview";
    const queue = () =>
      db
        .from("member_identity_reviews")
        .select("id,state,requested_at,expires_at,method")
        .eq("organization_id", org);
    if (req.method === "GET") {
      if (owner) {
        const { data, error } = await db
          .from("member_identity_reviews")
          .select(
            "id,requested_at,method,provider_session,members!inner(member_id,full_name,organization_id)",
          )
          .eq("organization_id", org)
          .eq("members.organization_id", org)
          .eq("state", "pending")
          .order("requested_at")
          .limit(50);
        if (error || !data) throw Error();
        return reply({
          reviews: data.map((x: any) => ({
            id: x.id,
            requested: x.requested_at,
            method: x.method,
            reference: x.provider_session,
            name: x.members.full_name,
            number: x.members.member_id,
          })),
          preview,
        });
      }
      const { data, error } = await queue()
        .eq("member_id", actor)
        .order("requested_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw Error();
      const state =
        data?.state === "verified" &&
        !(Date.parse(data.expires_at) > Date.now())
          ? "expired"
          : data?.state || "new";
      const online = await onlineAllowed();
      const recent =
        online && !["pending", "verified"].includes(state)
          ? (await attempts()).data
          : null;
      const checking =
        recent?.state === "pending" &&
        Date.parse(recent.expires_at) > Date.now();
      const cooldown =
        recent &&
        recent.state !== "unavailable" &&
        Date.parse(recent.started_at) + 86400000 > Date.now();
      return reply({
        checking,
        cooldown: cooldown
          ? new Date(Date.parse(recent.started_at) + 86400000).toISOString()
          : undefined,
        state,
        method: data?.method,
        needsPhotos: !!data && state === "pending" && (data.method !== "ninja" &&
          (data.method !== "documents" || Date.parse(data.requested_at) + 604800000 <= Date.now())),
        expires: data?.expires_at,
        preview,
        live: !!online,
      });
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
      if (
        !(await allowAuthRequest(
          "member-identity:" + org + ":" + actor + ":" + action,
          action === "status" ? 20 : 4,
        ))
      )
        return fail("Please wait before trying again.", 429);
      if (action === "request") return fail("Send a selfie and photo ID from My profile.",preview ? 403 : 410);
      {
        if (!live || preview || b.sandbox || !(await onlineAllowed()))
          return fail("Online verification is unavailable.", 409);
        if (action === "start") {
          const flow = await live.flow();
          const { data: reservation, error } = await db.rpc(
            "ninja_member_start",
            { p_org: org, p_member: actor, p_flow: flow },
          );
          if (error || !reservation)
            return fail(
              error?.code === "P0001"
                ? error.message.replace(/an in-person review|in-person review/gi,"photo review")
                : "Online verification is unavailable.",
              409,
            );
          const persist = (patch: Record<string, unknown>) =>
            db
              .from("ninja_member_attempts")
              .update(patch)
              .eq("id", reservation.id)
              .eq("organization_id", org)
              .eq("member_id", actor)
              .eq("state", "starting")
              .select("id")
              .single();
          try {
            const link = await live.start(
              flow,
              reservation.id,
              reservation.values,
            );
            const saved = await persist({
              state: "pending",
              session_id: link.id,
              expires_at: link.expires,
            });
            if (saved.error || !saved.data) throw Error();
            return reply({ url: link.url });
          } catch {
            // A link that wasn't handed out can't be used to submit a check.
            await persist({ state: "unavailable" });
            return fail(
              "Could not start Ninja. Please try later or submit photos.",
              503,
            );
          }
        }
        const { data: a, error } = await attempts();
        if (
          error ||
          !a ||
          a.state !== "pending" ||
          !a.session_id ||
          Date.parse(a.expires_at) <= Date.now()
        )
          return fail("No current check. Refresh your identity status.", 409);
        const result = await live.status(a.session_id, a.flow_id, a.id);
        if (result === "pending") return reply({ outcome: "pending" });
        const done = await db.rpc("ninja_member_finish", {
          p_org: org,
          p_member: actor,
          p_attempt: a.id,
          p_session: a.session_id,
          p_outcome: result,
        });
        if (done.error || done.data !== result)
          return fail("Refresh your identity status and try again.", 409);
        return reply({ outcome: result });
      }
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
