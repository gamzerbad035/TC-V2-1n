import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/server";
import { allowAuthRequest } from "@/lib/auth-actions";
import { audit, json, fail } from "./server";
import { sources, statuses, priorities, type Right } from "./policy";
import { history, reply } from "./letters";
import { ticketAccess } from "./policy";
import { mailWork } from "./mail";
type Actor = { id: string; name: string; permissions: Right[] };
const create = z.object({
  action: z.literal("create"),
  subject: z.string().trim().min(3).max(130),
  details: z.string().trim().min(3).max(3000),
  source: z.enum(sources),
  priority: z.enum(priorities),
});
const ticket = z.object({ id: z.number().positive().int().safe() });
const input = z.union([
  create,
  ticket.extend({
    action: z.literal("reply"),
    updated_at: z.string().datetime({ offset: true }),
    body: z
      .string()
      .trim()
      .min(1)
      .max(8000)
      .regex(/^[^\x00]+$/),
  }),
  ticket.extend({
    action: z.literal("note"),
    body: z.string().trim().min(1).max(2000),
  }),
  ticket.extend({
    action: z.literal("change"),
    updated_at: z.string().datetime({ offset: true }),
    status: z.enum(statuses),
    assignee: z.string().uuid().nullable(),
    priority: z.enum(priorities),
  }),
]);
export async function work(req: Request, a: Actor, owner = false) {
  const url = new URL(req.url),
    p = url.searchParams,
    section = p.get("section"),
    db = createAdminClient();
  const can = (k: Right) => a.permissions.includes(k);
  if (section === "mail") return mailWork(req, a);
  if (section === "lookup" && can("lookup") && req.method === "GET") {
    const code = p.get("code")?.trim();
    if (!code || !/^[a-z0-9-]{2,50}$/i.test(code))
      return fail("Enter the exact cooperative ID or subdomain.", 400);
    if (!(await allowAuthRequest("desk-lookup:" + a.id, 50)))
      return fail("Try again later.", 429);
    const { data, error } = await db
      .from("organizations")
      .select(
        "name,cooperative_id,portal_subdomain,status,subscription_plan,subscription_status,subscription_end_date",
      )
      .or(
        "cooperative_id.eq." +
          code.toUpperCase() +
          ",portal_subdomain.eq." +
          code.toLowerCase(),
      )
      .limit(2);
    if (error) throw Error();
    await audit(a, "Cooperative lookup", code);
    return json({ results: data });
  }
  if (section === "diagnostics" && can("diagnostics") && req.method === "GET") {
    const r = await db
      .from("wa_messages")
      .select("sender,delivery,meta_error_code,created_at")
      .neq("sender", "customer")
      .order("created_at", { ascending: false })
      .limit(30);
    if (r.error) throw Error();
    return json({ results: r.data });
  }
  if (section !== "tickets" || !can("tickets")) return fail();
  async function permitted(id: number) {
    const { data, error } = await db
      .from("desk_tickets")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (error) throw Error();
    return data && ticketAccess(data.mailbox, a.permissions, owner)
      ? data
      : null;
  }
  if (req.method === "GET") {
    if (p.has("id")) {
      const id = p.get("id")!;
      if (!/^\d{1,15}$/.test(id)) return fail();
      const t = await permitted(Number(id));
      if (!t) return fail();
      const before = p.get("before");
      if (
        before &&
        !z.string().datetime({ offset: true }).safeParse(before).success
      )
        return fail();
      const r = await db
        .from("desk_notes")
        .select("id,author,body,created_at")
        .eq("ticket", id)
        .order("id", { ascending: false })
        .limit(100);
      if (r.error) throw Error();
      return json({
        notes: r.data,
        ...(t.mailbox ? await history(t, before) : {}),
      });
    }
    const offset = Number(p.get("offset") || 0);
    if (!Number.isSafeInteger(offset) || offset < 0) return fail();
    const boxes = ["support", "enquiry", "info"].filter((box) =>
      ticketAccess(box, a.permissions, owner),
    );
    let list = db.from("desk_tickets").select("*", { count: "exact" });
    if (!owner)
      list = boxes.length
        ? list.or("mailbox.is.null,mailbox.in.(" + boxes.join(",") + ")")
        : list.is("mailbox", null);
    const box = p.get("box"),
      state = p.get("state"),
      q = p.get("q")?.trim();
    if (box === "email") list = list.not("mailbox", "is", null);
    else if (box && boxes.includes(box)) list = list.eq("mailbox", box);
    else if (box) return fail();
    if (state === "open")
      list = list.not("status", "in", '("Closed","Resolved")');
    else if (state === "closed")
      list = list.in("status", ["Closed", "Resolved"]);
    else if (state === "mine" && !owner) list = list.eq("assignee", a.id);
    if (q) {
      const n = q.match(/^#?(?:COO-)?(\d{1,15})$/i);
      if (n) list = list.eq("id", Number(n[1]));
      else if (/^[a-z0-9@. +_-]{1,100}$/i.test(q))
        list = list.or("subject.ilike.*" + q + "*,customer.ilike.*" + q + "*");
      else return fail("Search by ticket ID, email or subject keywords.", 400);
    }
    const [tickets, team] = await Promise.all([
      list.order("updated_at", { ascending: false }).range(offset, offset + 49),
      db
        .from("desk_officers")
        .select("id,name,permissions")
        .eq("state", "active")
        .contains("permissions", ["tickets"]),
    ]);
    if (tickets.error || team.error) throw Error();
    return json({
      tickets: tickets.data,
      count: tickets.count,
      team: team.data.map(({ id, name, permissions }) => ({
        id,
        name,
        boxes: owner ? boxes.filter((b) => ticketAccess(b, permissions)) : [],
      })),
      boxes,
      canReply: can("email_reply"),
    });
  }
  const parsed = input.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail("Check the ticket information.", 400);
  const d = parsed.data;
  if (d.action === "create") {
    const r = await db
      .from("desk_tickets")
      .insert({
        subject: d.subject,
        source: d.source,
        priority: d.priority,
        details: d.details,
        created_by: a.id,
      })
      .select("id")
      .single();
    if (r.error) throw Error();
    await audit(a, "Opened ticket", r.data.id);
    return json(r.data);
  }
  const t = await permitted(d.id);
  if (!t) return fail();
  if (d.action === "reply") return reply(t, a, owner, d.updated_at, d.body);
  if (d.action === "note") {
    const r = await db
      .from("desk_notes")
      .insert({ ticket: d.id, author: a.name, body: d.body });
    if (r.error) throw Error();
    await audit(a, "Added internal note", d.id);
    return json({ ok: true });
  }
  if (!owner && ["Closed", "Resolved"].includes(d.status) && !can("resolve"))
    return fail();
  const assigned = ["New", "Escalated"].includes(d.status) ? null : d.assignee;
  if (!owner && assigned !== a.id && d.status !== "Escalated") return fail();
  if (
    !assigned &&
    !(owner && t.mailbox && d.status !== "Assigned") &&
    ["Assigned", "In progress", "Awaiting customer"].includes(d.status)
  )
    return fail("Choose an officer.", 400);
  if (assigned) {
    const valid = await db
      .from("desk_officers")
      .select("id")
      .eq("id", assigned)
      .eq("state", "active")
      .contains("permissions", t.mailbox ? ["tickets", t.mailbox] : ["tickets"])
      .maybeSingle();
    if (!valid.data)
      return fail("Choose an active officer with ticket access.", 409);
  }
  let q = db
    .from("desk_tickets")
    .update({
      status: d.status,
      priority: d.priority,
      assignee: assigned,
      updated_at: new Date().toISOString(),
    })
    .eq("id", d.id)
    .eq("updated_at", d.updated_at);
  if (!owner) {
    q = q.not(
      "status",
      "in",
      d.status === "Closed"
        ? '("Closed","Escalated")'
        : '("Closed","Escalated","Resolved")',
    );
    if (d.status === "In progress" || d.status === "Escalated")
      q = q.or("assignee.is.null,assignee.eq." + a.id);
    else q = q.eq("assignee", a.id);
  }
  const r = await q.select("id").maybeSingle();
  if (r.error) throw Error();
  if (!r.data)
    return fail("This ticket changed or belongs to another officer.", 409);
  await audit(a, "Ticket · " + d.status, d.id);
  return json({ ok: true });
}
