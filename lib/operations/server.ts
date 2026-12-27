import "server-only";
import { staffSubscriptionActive } from "@/lib/staff-permissions";
import { advancedOperation } from "./model";
import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { staffOwner } from "@/lib/staff-owner";
import { getMemberSession } from "@/lib/member-auth";
import { confirmMemberActionPassword } from "@/lib/member-action-password";
import { createAdminClient } from "@/lib/supabase/server";
import { walletMode } from "@/lib/cooperative-wallet";
import { Invalid, register, type RecordRow } from "./register";
import { money, names, type Person, type Role } from "./model";
const headers = { "Cache-Control": "private, no-store" };
const fail = (error: string, status = 409) =>
  NextResponse.json({ error }, { headers, status });
export async function operations(req: Request, role: Role) {
  try {
    const owner = role === "owner" ? await staffOwner() : null;
    const member = role === "member" ? await getMemberSession() : null;
    const org = owner?.organizationId ?? member?.organizationId,
      actor = owner?.userId ?? member?.memberId;
    if (
      !org ||
      !actor ||
      member?.requirePasswordChange ||
      (member && !["active", "approved"].includes(member.status))
    )
      return fail("Sign in with an active account.", 401);
    const db = createAdminClient(),
      mode = await walletMode(org);
    const { data: plan, error: planError } = await db
      .from("organizations")
      .select(
        "status,subscription_plan,subscription_status,subscription_end_date",
      )
      .eq("id", org)
      .single();
    if (planError || !plan) throw Error();
    const advanced = staffSubscriptionActive(plan);
    const isWrite = req.method === "POST";
    let body: Record<string, unknown> = {};
    if (isWrite) {
      if (
        !req.headers.get("content-type")?.startsWith("application/json") ||
        req.headers.get("sec-fetch-site") === "cross-site"
      )
        return fail("Invalid request.", 403);
      const raw = await req.text();
      if (raw.length > 15000) return fail("The request is too large.", 413);
      body = JSON.parse(raw);
      if (
        !body ||
        (body.step !== "preview" && body.step !== "confirm") ||
        body.mode !== mode ||
        !Number.isSafeInteger(body.version) ||
        typeof body.key !== "string" ||
        !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(
          body.key,
        )
      )
        return fail("Refresh the current register before continuing.");
    }
    if (isWrite && !advanced && advancedOperation(body.kind))
      return fail(
        "New payroll, welfare, AGM and dividend activity requires Standard or Premium.",
        403,
      );
    async function directory() {
      const people: Person[] = [];
      for (let offset = 0; ; offset += 500) {
        const { data, error } = await db
          .from("members")
          .select("id,member_id,full_name,status")
          .eq("organization_id", org!)
          .order("id")
          .range(offset, offset + 499);
        if (error || !data) throw Error();
        people.push(
          ...data.map((p) => ({
            id: p.id,
            name: p.full_name || p.member_id,
            code: p.member_id,
            active: ["active", "approved"].includes(p.status),
          })),
        );
        if (data.length < 500) return people;
      }
    }
    async function events() {
      const rows: RecordRow[] = [];
      for (let offset = 0; ; offset += 500) {
        const { data, error } = await db
          .from("coop_operations")
          .select(
            "seq,request_id,kind,member_id,parent_id,amount,debit,credit,reference,details,created_at",
          )
          .eq("organization_id", org!)
          .eq("financial_mode", mode)
          .order("seq")
          .range(offset, offset + 499);
        if (error || !data) throw Error();
        rows.push(...(data as RecordRow[]));
        if (data.length < 500) return rows;
      }
    }
    const [people, history, prior] = await Promise.all([
      directory(),
      events(),
      role === "owner" && mode === "live"
        ? db
            .from("contributions")
            .select("id", { count: "exact", head: true })
            .eq("organization_id", org)
            .eq("contribution_type", "shares")
        : { count: 0, error: null },
    ]);
    if (prior.error) throw Error();
    const book = register({
      people,
      history,
      mode,
      role,
      actor,
      legacy: prior.count ?? 0,
    });
    if (!isWrite)
      return NextResponse.json({ ...book.view(), advanced }, { headers });
    // Other attendees can check in and vote concurrently. Rebuild the entry
    // against current data and require that the same ballot was already open.
    const ballot =
      role === "member" &&
      (body.kind === "vote" || body.kind === "attend") &&
      typeof body.version === "number" &&
      body.version <= history.length &&
      history.some(
        (r) =>
          r.kind === "open" &&
          r.parent_id === body.parent &&
          r.seq <= Number(body.version),
      );
    if (body.version !== history.length && !ballot)
      return fail(
        "The register has changed. Refresh and review the latest records.",
      );
    const item = book.prepare(body);
    const fingerprint = createHash("sha256")
      .update(
        JSON.stringify([org, actor, role, mode, body.key, body.version, item]),
      )
      .digest("hex");
    const subject = item.member_id
      ? people.find((p) => p.id === item.member_id)
      : null;
    const summary = [
      names[item.kind],
      subject ? subject.name + " · " + subject.code : null,
      item.amount ? money(item.amount) : null,
      item.reference,
      item.details.title,
      item.details.month,
      item.details.choice,
      item.details.outcome,
    ]
      .filter(Boolean)
      .join(" · ");
    if (body.step === "preview") {
      return NextResponse.json(
        {
          fingerprint,
          summary,
          roster: item.details.roster?.length,
          allocations: role === "owner" ? item.details.allocations : undefined,
          note: item.details.note,
        },
        { headers },
      );
    }
    if (body.fingerprint !== fingerprint)
      return fail("These details have changed. Review the entry again.");
    if (member) {
      const denied = await confirmMemberActionPassword(member, body.password);
      if (denied) return denied;
    }
    const { data, error } = await db.rpc("record_coop_operation", {
      p_org: org,
      p_actor: actor,
      p_role: role,
      p_mode: mode,
      p_id: body.key,
      p_version: history.length,
      p_event: item,
    });
    if (error || !data)
      return fail(
        error?.code === "P0001"
          ? error.message
          : "Unable to confirm this record. Refresh before retrying.",
      );
    return NextResponse.json({ success: true, seq: data.seq }, { headers });
  } catch (error) {
    if (error instanceof Invalid) return fail(error.message, 400);
    if (error instanceof SyntaxError) return fail("Invalid request.", 400);
    return fail(
      "Records unavailable. Refresh to confirm the current status.",
      503,
    );
  }
}
