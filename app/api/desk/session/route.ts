import { NextResponse } from "next/server";
import { randomInt } from "node:crypto";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/server";
import { sendEmail } from "@/lib/email";
import { allowAuthRequest } from "@/lib/auth-actions";
import { administrativeAttempt } from "@/lib/administrative-attempt";
import { validPassword } from "@/lib/auth-input";
import {
  cookieName,
  token,
  digest,
  until,
  json,
  fail,
  officer,
  validRequest,
  audit,
  cleared,
} from "@/lib/desk/server";
const key = z.string().regex(/^[0-9a-f]{64}$/);
const password = z
  .string()
  .min(1)
  .max(72)
  .refine((v) => Buffer.byteLength(v) <= 72);
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("activate"), invite: key, password }),
  z.object({
    action: z.literal("login"),
    email: z.string().trim().toLowerCase().email().max(254),
    password,
  }),
  z.object({
    action: z.literal("verify"),
    challenge: key,
    code: z.string().regex(/^\d{6}$/),
  }),
  z.object({ action: z.literal("logout") }),
]);
const invalid = () =>
  fail(
    "Sign-in failed. Check your details or request a new invitation from the owner.",
    401,
  );
const unavailable = () =>
  fail("Sign-in is temporarily unavailable. Please try again.", 503);
function session(value: string) {
  const r = NextResponse.json(
    { ok: true },
    { headers: { "Cache-Control": "private, no-store" } },
  );
  r.cookies.set(cookieName, value, {
    secure: true,
    httpOnly: true,
    sameSite: "strict",
    path: "/",
    maxAge: value ? 28800 : 0,
  });
  return r;
}
export async function GET(req: Request) {
  try {
    const a = await officer(req);
    if (!a) return fail("Sign in to continue.", 401);
    if (!a.last_seen || Date.parse(a.last_seen) < Date.now() - 50000)
      await createAdminClient()
        .from("desk_officers")
        .update({ last_seen: until(0) })
        .eq("id", a.id)
        .eq("revision", a.revision)
        .eq("state", "active");
    return json({
      id: a.id,
      name: a.name,
      title: a.title,
      receiving: !!process.env.RESEND_RECEIVING_API_KEY?.trim(),
      permissions: a.permissions,
    });
  } catch {
    return unavailable();
  }
}
export async function POST(req: Request) {
  let attempt: ReturnType<typeof administrativeAttempt> | undefined;
  try {
    if (!validRequest(req)) return fail();
    const parsed = schema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return fail("Check the information entered.", 400);
    const d = parsed.data,
      db = createAdminClient();
    if (d.action === "logout") {
      const a = await officer(req);
      if (a) {
        const r = await db
          .from("desk_officers")
          .update({ ...cleared, last_seen: null })
          .eq("id", a.id)
          .eq("revision", a.revision);
        if (r.error) throw Error();
        await audit(a, "Signed out");
      }
      return session("");
    }
    const ip =
      process.env.VERCEL === "1"
        ? req.headers.get("x-vercel-forwarded-for")
        : "local";
    if (!(await allowAuthRequest("desk-ip:" + ip, 45)))
      return fail("Please try again later.", 429);
    if (d.action === "activate") {
      if (d.password.length < 12 || !validPassword(d.password))
        return fail(
          "Use at least 12 characters with upper and lower case, a number and a symbol.",
          400,
        );
      const hash = digest(d.invite);
      const found = await db
        .from("desk_officers")
        .select("id,name")
        .eq("invite_hash", hash)
        .eq("state", "invited")
        .gt("invite_until", until(0))
        .maybeSingle();
      if (!found.data) return invalid();
      const result = await db
        .from("desk_officers")
        .update({
          password_hash: await bcrypt.hash(d.password, 12),
          invite_hash: null,
          invite_until: null,
          state: "active",
          revision: crypto.randomUUID(),
        })
        .eq("invite_hash", hash)
        .eq("state", "invited")
        .gt("invite_until", until(0))
        .select("id")
        .maybeSingle();
      if (!result.data) return invalid();
      await audit(found.data, "Activated account");
      return json({ ok: true });
    }
    const query = db
      .from("desk_officers")
      .select("id,name,email,revision,password_hash,code_until")
      .eq("state", "active");
    const { data: a, error } = await (
      d.action === "login"
        ? query.eq("email", d.email)
        : query.eq("challenge", digest(d.challenge))
    ).maybeSingle();
    if (error) throw Error();
    if (!a) return invalid();
    attempt = administrativeAttempt("desk-" + a.id + "@officer.invalid");
    const blocked = await attempt.run("begin");
    if (blocked) return blocked;
    const update = () => db.from("desk_officers");
    if (d.action === "login") {
      if (!(await bcrypt.compare(d.password, a.password_hash))) {
        const lock = await attempt.run("failure");
        await audit(a, "Password rejected");
        return lock || invalid();
      }
      if (!(await allowAuthRequest("desk-code:" + a.id, 5)))
        return fail("Please wait before requesting another code.", 429);
      const challenge = token(),
        code = String(randomInt(100000, 1000000));
      const changed = await update()
        .update({
          challenge: digest(challenge),
          code_hash: digest(challenge + code),
          code_until: until(300),
        })
        .eq("id", a.id)
        .eq("revision", a.revision)
        .eq("state", "active")
        .select("id")
        .maybeSingle();
      if (!changed.data) return invalid();
      const sent = await sendEmail({
        to: a.email,
        subject: "Your CoovantaOS staff verification code",
        text:
          "Your sign-in code is " +
          code +
          ". It expires in five minutes. Never share it.",
        html:
          "<p>Use this code to sign in to the support desk.</p><h2>" +
          code +
          "</h2><p>It expires in five minutes. Never share this code.</p>",
      });
      if (!sent.success) return unavailable();
      return json({ challenge });
    }
    const value = token();
    const result = await update()
      .update({
        ...cleared,
        session_hash: digest(value),
        session_until: until(28800),
        last_seen: until(0),
      })
      .eq("id", a.id)
      .eq("revision", a.revision)
      .eq("state", "active")
      .eq("challenge", digest(d.challenge))
      .eq("code_hash", digest(d.challenge + d.code))
      .gt("code_until", until(0))
      .select("id")
      .maybeSingle();
    if (result.error) throw Error();
    if (!result.data) {
      const lock = await attempt.run("failure");
      await audit(a, "Verification rejected");
      return lock || invalid();
    }
    await attempt.run("success");
    await audit(a, "Signed in");
    return session(value);
  } catch {
    return unavailable();
  } finally {
    await attempt?.release();
  }
}
