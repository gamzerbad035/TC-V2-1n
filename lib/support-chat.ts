import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { platformActor, cooperativeActor } from "@/lib/console/server";
import { getMemberSession } from "@/lib/member-auth";
import { getStaffSession } from "@/lib/staff-auth";
import { createAdminClient } from "@/lib/supabase/server";
import { allowAuthRequest } from "@/lib/auth-actions";
import {
  supportScope,
  canReadSupport,
  type SupportIdentity,
  type SupportPortal,
} from "@/lib/support-policy";
import { staffSeatUsage } from "@/lib/staff-seats";
import { staffCan, staffSubscriptionActive } from "@/lib/staff-permissions";
import { supportAnswer } from "@/lib/support-ai";
export async function supportIdentity(
  portal: SupportPortal,
): Promise<SupportIdentity | null> {
  const jar = await cookies();
  if (portal === "member") {
    const m = await getMemberSession(true);
    return m && !m.requirePasswordChange
      ? { id: m.memberId, name: m.fullName, org: m.organizationId, portal }
      : null;
  }
  if (jar.has("member_session")) return null;
  if (portal === "staff") {
    const s = await getStaffSession();
    return s && staffCan(s, "support")
      ? { id: s.staffDbId, name: s.fullName, org: s.organizationId, portal }
      : null;
  }
  if (jar.has("staff_session")) return null;
  if (portal === "platform") {
    const a = await platformActor();
    return a
      ? {
          id: a.userId,
          name: a.name || "CoovantaOS support",
          org: null,
          portal,
        }
      : null;
  }
  const a = await cooperativeActor();
  if (!a) return null;
  // Only a verified owner can use the cooperative portal. Staff use their own role-checked portal.
  const { data, error } = await createAdminClient()
    .from("organization_admins")
    .select("full_name")
    .eq("user_id", a.userId)
    .eq("organization_id", a.organizationId)
    .eq("status", "active")
    .maybeSingle();
  if (error) throw Error("Identity unavailable");
  return data
    ? {
        id: a.userId,
        name: data.full_name || "Cooperative administrator",
        org: a.organizationId,
        portal,
      }
    : null;
}
async function agents(actor: SupportIdentity, inbox: boolean) {
  const scope = supportScope(actor, inbox),
    db = createAdminClient();
  if (!scope.agent) return [];
  if (scope.channel === "platform") {
    const r = await db
      .from("super_admins")
      .select("user_id,full_name")
      .eq("status", "active")
      .limit(100);
    if (r.error) throw Error("Agents unavailable");
    const officers = await db
      .from("desk_officers")
      .select("id,name")
      .eq("state", "active")
      .contains("permissions", ["live"]);
    if (officers.error) throw Error("Agents unavailable");
    return [
      ...(r.data || []).map((x) => ({
        id: x.user_id,
        name: x.full_name || "CoovantaOS support",
      })),
      ...(officers.data || []),
    ];
  }
  const [owners, staff, organization] = await Promise.all([
    db
      .from("organization_admins")
      .select("user_id,full_name")
      .eq("organization_id", scope.org)
      .eq("status", "active"),
    db
      .from("cooperative_users")
      .select("id,full_name,permissions,is_primary_admin,role")
      .eq("organization_id", scope.org)
      .eq("status", "active"),
    db
      .from("organizations")
      .select(
        "status,subscription_plan,subscription_status,subscription_end_date",
      )
      .eq("id", scope.org)
      .single(),
  ]);
  if (owners.error || staff.error || organization.error)
    throw Error("Agents unavailable");
  const allocated: { allowedIds: string[] } = staffSubscriptionActive(
    organization.data,
  )
    ? await staffSeatUsage(scope.org!, organization.data.subscription_plan)
    : { allowedIds: [] };
  return [
    ...(owners.data || []).map((x) => ({
      id: x.user_id,
      name: x.full_name || "Cooperative administrator",
    })),
    ...(staff.data || [])
      .filter(
        (x) =>
          allocated.allowedIds.includes(x.id) &&
          staffCan(
            { role: x.role, duties: x.permissions?.duties },
            "support",
          ) &&
          !x.permissions?.retired &&
          !x.is_primary_admin,
      )
      .map((x) => ({
        id: x.id,
        name: x.full_name || "Operations administrator",
      })),
  ];
}
const input = z.object({
  action: z.enum(["start", "message", "claim", "assign", "handoff", "resolve"]),
  id: z.string().uuid().optional(),
  body: z.string().trim().min(1).max(4000).optional(),
  clientId: z.string().uuid().optional(),
  targetId: z.string().uuid().optional(),
});
const fail = (error: string, status: number) =>
  NextResponse.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
export function supportHandlers(
  portal: SupportPortal,
  deskIdentity?: (request: Request) => Promise<SupportIdentity | null>,
) {
  return {
    GET: async (request: Request) => {
      try {
        const a = await (deskIdentity
          ? deskIdentity(request)
          : supportIdentity(portal));
        if (!a) return fail("Support access required.", 403);
        const url = new URL(request.url),
          inbox = url.searchParams.get("inbox") === "1",
          scope = supportScope(a, inbox),
          db = createAdminClient();
        if (url.searchParams.get("summary") === "1") {
          const queue = portal === "platform" && scope.agent && !deskIdentity;
          let q = db
            .from("support_conversations")
            .select("id", { count: "exact", head: !queue })
            .eq("channel", scope.channel)
            .eq("status", "waiting");
          if (scope.org) q = q.eq("organization_id", scope.org);
          if (!scope.agent) q = q.eq("requester_id", a.id);
          if (queue)
            q = q.order("last_message_at", { ascending: false }).limit(500);
          const r = await q;
          if (r.error) throw Error("Queue unavailable");
          return NextResponse.json(
            {
              scope,
              waiting: r.count || 0,
              ...(queue
                ? { waitingIds: (r.data || []).map((row) => row.id) }
                : {}),
            },
            { headers: { "Cache-Control": "no-store" } },
          );
        }
        const id = url.searchParams.get("id");
        if (id) {
          if (!z.string().uuid().safeParse(id).success)
            return fail("Invalid conversation.", 400);
          const c = await db
            .from("support_conversations")
            .select("*")
            .eq("id", id)
            .maybeSingle();
          if (c.error) throw Error("Read failed");
          if (!c.data || !canReadSupport(a, inbox, c.data))
            return fail("Conversation unavailable.", 404);
          const before = url.searchParams.get("before");
          let q = db
            .from("support_messages")
            .select("id,sender_role,sender_name,body,created_at")
            .eq("conversation_id", id)
            .order("id", { ascending: false })
            .limit(100);
          if (before) {
            if (!/^\d{1,18}$/.test(before))
              return fail("Invalid message cursor.", 400);
            q = q.lt("id", before);
          }
          const m = await q;
          if (m.error) throw Error("Read failed");
          return NextResponse.json(
            {
              actor: a,
              scope,
              conversation: c.data,
              messages: (m.data || []).reverse(),
              hasOlder: m.data?.length === 100,
            },
            { headers: { "Cache-Control": "no-store" } },
          );
        }
        let q = db
          .from("support_conversations")
          .select("*")
          .eq("channel", scope.channel)
          .order("last_message_at", { ascending: false })
          .limit(100);
        if (scope.org) q = q.eq("organization_id", scope.org);
        if (!scope.agent) q = q.eq("requester_id", a.id);
        // Waiting queue is loaded separately, so old unresolved chats cannot disappear behind history.
        let waiting = db
          .from("support_conversations")
          .select("id", { count: "exact", head: true })
          .eq("channel", scope.channel)
          .eq("status", "waiting");
        if (scope.org) waiting = waiting.eq("organization_id", scope.org);
        if (!scope.agent) waiting = waiting.eq("requester_id", a.id);
        const status = url.searchParams.get("status");
        if (
          status &&
          ["assistant", "waiting", "active", "resolved"].includes(status)
        )
          q = q.eq("status", status);
        const [list, team, count] = await Promise.all([
          q,
          deskIdentity ? [] : agents(a, inbox),
          waiting,
        ]);
        if (list.error || count.error) throw Error("Inbox unavailable");
        const ids = [
          ...new Set((list.data || []).map((c) => c.organization_id)),
        ];
        const orgs = ids.length
          ? await db
              .from("organizations")
              .select("id,name,cooperative_id")
              .in("id", ids)
          : { data: [], error: null };
        if (orgs.error) throw Error("Cooperatives unavailable");
        const organizations = new Map((orgs.data || []).map((o) => [o.id, o]));
        return NextResponse.json(
          {
            actor: a,
            scope,
            conversations: (list.data || []).map((c) => ({
              ...c,
              organization: organizations.get(c.organization_id),
            })),
            agents: team,
            waiting: count.count || 0,
          },
          { headers: { "Cache-Control": "no-store" } },
        );
      } catch {
        return fail("Support is temporarily unavailable. Please retry.", 503);
      }
    },
    POST: async (request: Request) => {
      try {
        if (request.headers.get("origin") !== new URL(request.url).origin)
          return fail("Request origin could not be verified.", 403);
        const a = await (deskIdentity
          ? deskIdentity(request)
          : supportIdentity(portal));
        if (!a) return fail("Support access required.", 403);
        const parsed = input.safeParse(await request.json());
        if (!parsed.success)
          return fail("Check your message and try again.", 400);
        const d = parsed.data,
          inbox = new URL(request.url).searchParams.get("inbox") === "1",
          scope = supportScope(a, inbox);
        if (!(await allowAuthRequest("support:" + a.portal + ":" + a.id, 100)))
          return fail(
            "Please wait a moment before sending another message.",
            429,
          );
        if (d.action !== "start" && !d.id)
          return fail("Select a conversation.", 400);
        if (deskIdentity) {
          if (!["message", "claim", "resolve"].includes(d.action))
            return fail("Access denied.", 403);
          if (d.action === "resolve") {
            const check = await createAdminClient()
              .from("support_conversations")
              .select("id")
              .eq("id", d.id)
              .eq("assigned_id", a.id)
              .eq("channel", "platform")
              .eq("status", "active")
              .maybeSingle();
            if (!check.data) return fail("Take this conversation first.", 403);
          }
        }
        if (d.action === "message" && (!d.body || !d.clientId))
          return fail("A message and retry ID are required.", 400);
        if (["claim", "assign", "resolve"].includes(d.action) && !scope.agent)
          return fail("Agent access required.", 403);
        if (d.action === "start" && scope.agent)
          return fail("Open a requester chat to reply.", 400);
        let target: { id: string; name: string } | undefined;
        if (d.action === "claim") target = { id: a.id, name: a.name };
        if (d.action === "assign") {
          if (a.portal === "staff")
            return fail(
              "Only cooperative owners can reassign conversations.",
              403,
            );
          target = (await agents(a, inbox)).find((t) => t.id === d.targetId);
          if (!target) return fail("Select an active support agent.", 400);
        }
        const db = createAdminClient();
        const args = {
          p_id: d.id || null,
          p_channel: scope.channel,
          p_org: scope.org,
          p_actor: a.id,
          p_name: a.name,
          p_agent: scope.agent,
          p_action: d.action,
          p_body: d.body || "",
          p_client: d.clientId || null,
          p_target: target?.id || null,
          p_target_name: target?.name || null,
        };
        const r = await db.rpc("support_chat_action", args);
        if (r.error)
          return fail(
            "This action is unavailable. Refresh the conversation and retry.",
            409,
          );
        // Only a newly persisted requester message can trigger an AI reply. A takeover wins under the DB lock.
        if (
          d.action === "message" &&
          !scope.agent &&
          scope.channel === "platform" &&
          r.data?.conversation?.status === "assistant" &&
          !r.data?.replayed
        ) {
          const answer = await supportAnswer(d.body!);
          const ai = await db.rpc("support_chat_action", {
            ...args,
            p_action: answer.handoff ? "assistant_handoff" : "assistant",
            p_body: answer.body,
            p_after: r.data.messageId,
          });
          if (ai.error)
            console.error("Support assistant persistence failed", {
              code: ai.error.code,
            });
        }
        return NextResponse.json(
          { success: true, result: r.data },
          { headers: { "Cache-Control": "no-store" } },
        );
      } catch {
        return fail(
          "Your request could not be completed. Retry with the same message.",
          503,
        );
      }
    },
  };
}
