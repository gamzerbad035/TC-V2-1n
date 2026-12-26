import "server-only";
import { cookies } from "next/headers";
import { hasSameRequestOrigin } from "@/lib/request-origin";
import { staffOwner } from "@/lib/staff-owner";
import { getMemberSession } from "@/lib/member-auth";
import { createAdminClient } from "@/lib/supabase/server";
import { allowAuthRequest } from "@/lib/auth-actions";
import {
  beginTest,
  testStatus,
  sandboxConfig,
  liveConfig,
  beginMember,
  completedMember,
} from "@/lib/prembly-sandbox";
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
    const sandbox = sandboxConfig(),
      live = liveConfig();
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
      return reply({
        state,
        method: data?.method,
        expires: data?.expires_at,
        preview,
        sandbox: !!sandbox,
        live: !!live,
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
    let session: string | null = null;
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
      if (action === "request" && preview)
        return fail("Live requests are disabled in preview.", 403);
      if (action !== "request") {
        const config = sandbox || live;
        if (!config || b.sandbox !== !!sandbox)
          return fail("Online verification is unavailable.", 409);
        const { data: m, error } = await db
          .from("members")
          .select("full_name,email,date_of_birth,phone,status")
          .eq("organization_id", org)
          .eq("id", actor)
          .single();
        if (error || !m || !["approved", "active"].includes(m.status))
          return fail("Check your membership with the cooperative.", 403);
        const subject = {
          attempt: JSON.stringify([org, actor, m.phone]),
          name: m.full_name,
          email: m.email,
          date: m.date_of_birth || "",
        };
        const jar = await cookies(),
          key = "__Host-member-check";
        if (action === "start") {
          const result = sandbox
            ? await beginTest(config, subject)
            : await beginMember(config, subject);
          jar.set(key, result.receipt, {
            path: "/",
            secure: true,
            httpOnly: true,
            sameSite: "strict",
            maxAge: sandbox ? 600 : 1800,
          });
          return reply({ url: result.url });
        }
        const proof = jar.get(key)?.value || "";
        if (sandbox)
          return reply({ test: await testStatus(config, subject, proof) });
        session = await completedMember(config, subject, proof);
        if (!session)
          return fail(
            "Session not confirmed. Finish the check or request in-person review.",
            409,
          );
      }
    }
    if (preview) return fail("Live reviews are disabled in preview.", 403);
    const { error } = await db.rpc("member_identity_action", {
      p_actor: actor,
      p_org: org,
      p_kind: role,
      p_action: owner ? action : "request",
      p_review: owner ? b.review : null,
      p_session: session,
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
