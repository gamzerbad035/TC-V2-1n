import { createAdminClient } from "@/lib/supabase/server";
import { sendEmail } from "@/lib/email";
import { escapeMail } from "@/lib/email-brand";
import { keys, validRights, type Right } from "./policy";
import { deskHost } from "./host";
import {
  token,
  digest,
  until,
  json,
  fail,
  fields,
  audit,
  cleared,
} from "./server";
import { z } from "zod";
import { mailboxes } from "@/lib/platform-contact";
const title = z
  .string()
  .trim()
  .min(2)
  .max(70)
  .regex(/^[^<>\x00-\x1f]+$/);
const profile = z.object({
  name: title,
  title,
  permissions: z.array(z.enum(keys as [Right, ...Right[]])).refine(validRights),
});
const existing = z.object({
  id: z.string().uuid(),
  revision: z.string().uuid(),
});
const schema = z.union([
  profile.extend({
    action: z.literal("invite"),
    seat: z.union([z.literal(1), z.literal(2)]),
    email: z.string().trim().toLowerCase().email().max(254),
  }),
  existing.merge(profile).extend({ action: z.literal("edit") }),
  existing.extend({ action: z.enum(["suspend", "resume", "reset", "retire"]) }),
]);
export async function overview() {
  const db = createAdminClient();
  const [team, events] = await Promise.all([
    db
      .from("desk_officers")
      .select(fields)
      .neq("state", "retired")
      .order("seat"),
    db
      .from("desk_events")
      .select("id,actor,actor_name,action,reference,created_at")
      .order("id", { ascending: false })
      .limit(80),
  ]);
  if (team.error || events.error) throw Error();
  return json({
    team: team.data,
    events: events.data,
    host: deskHost(),
    receiving: !!process.env.RESEND_RECEIVING_API_KEY?.trim(),
  });
}
export async function manage(
  owner: { id: string; name: string; email: string },
  input: unknown,
) {
  const parsed = schema.safeParse(input);
  if (!parsed.success)
    return fail(
      "Check the name, email and permissions. Refresh if this account has changed.",
      400,
    );
  const d = parsed.data,
    db = createAdminClient();
  const conflict = () =>
    fail(
      "This seat, address or account has changed. Refresh and try again.",
      409,
    );
  const invitation = token();
  const setup = {
    ...cleared,
    state: "invited",
    password_hash: null,
    last_seen: null,
    invite_hash: digest(invitation),
    invite_until: until(86400),
  };
  const host = deskHost();
  if (!host) return fail("Staff address is unavailable.", 503);
  let row;
  if (d.action === "invite") {
    if (
      [
        owner.email.toLowerCase(),
        ...Object.values(mailboxes).map((m) => m.email),
        "notifications@coovantaos.com.ng",
      ].includes(d.email.replace(/\+[^@]+@/, "@"))
    )
      return fail("Use an individual officer email address.", 400);
    const { data, error } = await db
      .from("desk_officers")
      .insert({
        ...setup,
        seat: d.seat,
        email: d.email,
        name: d.name,
        title: d.title,
        permissions: d.permissions,
      })
      .select(fields)
      .single();
    if (error)
      return error.code === "23505"
        ? conflict()
        : fail("Unable to create this seat.", 503);
    row = data;
  } else {
    const { data: old } = await db
      .from("desk_officers")
      .select(fields)
      .eq("id", d.id)
      .eq("revision", d.revision)
      .neq("state", "retired")
      .maybeSingle();
    if (!old) return conflict();
    let changes: Record<string, unknown>;
    switch (d.action) {
      case "edit":
        changes = { name: d.name, title: d.title, permissions: d.permissions };
        break;
      case "suspend":
        if (old.state !== "active") return conflict();
        changes = { state: "suspended" };
        break;
      case "resume":
        if (old.state !== "suspended") return conflict();
        changes = { state: "active" };
        break;
      case "reset":
        changes = setup;
        break;
      case "retire":
        changes = {
          state: "retired",
          password_hash: null,
          invite_hash: null,
          invite_until: null,
          permissions: [],
        };
        break;
    }
    const { data } = await db
      .from("desk_officers")
      .update({
        ...cleared,
        last_seen: null,
        ...changes,
        revision: crypto.randomUUID(),
      })
      .eq("id", d.id)
      .eq("revision", d.revision)
      .eq("state", old.state)
      .select(fields)
      .maybeSingle();
    if (!data) return conflict();
    row = data;
  }
  await audit(owner, "Team · " + d.action + " · " + row.name, row.id);
  if (d.action === "invite" || d.action === "reset") {
    const url = "https://" + host + "/desk#invite=" + invitation;
    const sent = await sendEmail({
      to: row.email,
      subject: "Set up your CoovantaOS support account",
      text:
        "Hello " +
        row.name +
        ", open your personal invitation to set a password. This link expires in 24 hours. Never forward it. " +
        url,
      html:
        "<p>Hello " +
        escapeMail(row.name) +
        ",</p><p>You have been invited to the CoovantaOS support desk as " +
        escapeMail(row.title) +
        '.</p><p><a href="' +
        url +
        '">Set up your staff account</a></p><p>This personal invitation expires in 24 hours. Never forward it. You will also need an email code each time you sign in.</p>',
    });
    if (!sent.success)
      return fail(
        "Seat reserved. Delivery could not be confirmed. Check the address and resend the invitation.",
        502,
      );
  }
  return json({ ok: true });
}
