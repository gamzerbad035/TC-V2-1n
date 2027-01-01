import { randomInt, randomBytes, createHmac } from "node:crypto";
import { allowAuthRequest, tokenHash } from "@/lib/auth-actions";
import { sessionSecret } from "@/lib/session-secret";
import { hasSameRequestOrigin } from "@/lib/request-origin";
import { guardTurnstile } from "@/lib/turnstile";
import { enrolment, reply, blocked } from "@/lib/enrolment";
import { createAdminClient } from "@/lib/supabase/server";
import { sendRegistrationPin, verifyOTP } from "@/lib/sms";
import { smsPhone } from "@/lib/sms-policy";
import { sendEmail } from "@/lib/email";
import { brandedMail, escapeMail } from "@/lib/email-brand";
import { normalizeEmail } from "@/lib/auth-input";
import { requestTenant } from "@/lib/tenant-host";
import { getMemberSession } from "@/lib/member-auth";
import type { NextRequest } from "next/server";

const fail = (error: string, status = 400) => reply({ error }, status);
const expired = () =>
  fail(
    "This check expired or your details changed. Start verification again.",
    410,
  );
const limited = () =>
  fail("Too many requests. Wait a few minutes before trying again.", 429);
const future = (minutes: number) =>
  new Date(Date.now() + minutes * 60000).toISOString();
const digest = (proof: string, code: string) =>
  createHmac("sha256", sessionSecret("member"))
    .update("contact:" + proof + ":" + code)
    .digest("hex");

export async function POST(req: NextRequest) {
  if (
    process.env.VERCEL_ENV === "preview" ||
    !req.headers.get("origin") ||
    !hasSameRequestOrigin(req) ||
    !req.headers.get("content-type")?.startsWith("application/json")
  )
    return fail("Use your live cooperative portal.", 403);
  try {
    const body = await req.json().catch(() => null);
    const action = body?.action,
      wallet = body?.purpose === "wallet",
      email = normalizeEmail(body?.email);
    if (
      !email ||
      !["email", "confirmEmail", "sms", "confirmSms"].includes(action)
    )
      return fail("Enter a valid email address.");
    const db = createAdminClient(),
      tenant = await requestTenant(req);
    const member = wallet ? await getMemberSession() : null;
    const org = wallet ? member?.organizationId : body.org;
    if (
      !org ||
      typeof org !== "string" ||
      !/^[0-9a-f-]{36}$/.test(org) ||
      (tenant && tenant.id !== org)
    )
      return fail("Open the correct cooperative portal.", 403);
    const phone = wallet
      ? ""
      : typeof body.phone === "string"
        ? body.phone.trim()
        : "";
    if (wallet) {
      if (
        !member ||
        member.status !== "active" ||
        member.requirePasswordChange ||
        email === normalizeEmail(member.email) ||
        action === "sms" ||
        action === "confirmSms"
      )
        return fail("Enter a different email address you control.");
      const { data } = await db
        .from("member_deposit_accounts")
        .select("id")
        .eq("organization_id", org)
        .eq("member_id", member.memberId)
        .eq("request_stage", "ownership")
        .is("customer_code", null)
        .is("account_number", null)
        .is("lease", null)
        .maybeSingle();
      if (!data)
        return fail("Refresh your wallet to check your current request.", 409);
    } else if (!smsPhone(phone) || !/^REG\d{6}$/.test(body.registration || ""))
      return fail("Check your invitation and mobile number.");
    const target = tokenHash(
      wallet
        ? "wallet:" + org + ":" + member!.memberId + ":" + email
        : org + ":" + email + ":" + phone,
    );
    const table = () => db.from("member_contact_challenges");
    if (action === "email") {
      const error = await guardTurnstile(req, body.turnstileToken, "signup");
      if (error) return error;
      if (
        !(await allowAuthRequest("member-email:" + email, 4)) ||
        !(await allowAuthRequest(
          "member-email-ip:" + (req.headers.get("x-real-ip") || org),
          40,
        ))
      )
        return limited();
      const { data: coop } = await db
        .from("organizations")
        .select("member_registration_id,name")
        .eq("id", org)
        .maybeSingle();
      if (
        !coop ||
        (!wallet &&
          (coop.member_registration_id !== body.registration ||
            !(await enrolment(org))?.ready))
      )
        return fail(blocked, 409);
      const token = randomBytes(32).toString("hex"),
        proof = tokenHash(token),
        code = String(randomInt(100000, 1000000));
      await table().delete().lt("expires_at", new Date().toISOString());
      const saved = await table().insert({
        proof,
        target,
        stage: "email",
        digest: digest(proof, code),
        expires_at: future(10),
      });
      if (saved.error) throw Error();
      const title = wallet
        ? "Verify your deposit email"
        : "Verify your email address";
      const purpose = wallet
        ? "personal deposit account"
        : "membership application";
      const sent = await sendEmail({
        to: email,
        subject: title + " · CoovantaOS",
        html: brandedMail(
          title,
          "<p>Enter this code on the " +
            escapeMail(coop.name) +
            " " +
            purpose +
            ' screen.</p><div style="background:#edf4ff;color:#062363;font-size:32px;letter-spacing:8px;text-align:center;padding:20px;border-radius:12px;font-weight:bold">' +
            code +
            "</div><p>This code expires in 10 minutes. Never share it with anyone, including support. If you did not request it, ignore this email.</p>",
        ),
        text:
          "Enter " +
          code +
          " on the " +
          purpose +
          " screen. Expires in 10 minutes. Never share this code.",
      });
      if (!sent.success)
        return fail(
          "Email could not be delivered. Check the address and retry.",
          503,
        );
      return reply({ token, stage: "email" });
    }
    if (typeof body.token !== "string" || !/^[a-f0-9]{64}$/.test(body.token))
      return expired();
    const proof = tokenHash(body.token),
      now = future(0);
    const query = () =>
      table()
        .select("stage,sent_at,pin_id")
        .eq("proof", proof)
        .eq("target", target)
        .gt("expires_at", now)
        .maybeSingle();
    const { data: row, error } = await query();
    if (error) throw error;
    if (!row) return expired();
    const code = body.code;
    const step = (values: object) =>
      table()
        .update(values)
        .eq("proof", proof)
        .eq("target", target)
        .eq("stage", row.stage)
        .gt("expires_at", future(0));
    if (action !== "sms" && (typeof code !== "string" || !/^\d{6}$/.test(code)))
      return fail("Enter a six-digit code.");
    if (action === "confirmEmail") {
      if (row.stage !== "email") return expired();
      if (!(await allowAuthRequest("member-email-code:" + proof, 5)))
        return limited();
      const r = await step({
        stage: wallet ? "verified" : "sms_ready",
        digest: null,
        expires_at: future(10),
      })
        .eq("digest", digest(proof, code))
        .select("proof")
        .maybeSingle();
      if (r.error) throw r.error;
      if (!r.data) return fail("The code does not match. Check your email.");
      if (wallet) {
        const updated = await db
          .from("member_deposit_accounts")
          .update({ deposit_email: email, request_stage: null })
          .eq("organization_id", org)
          .eq("member_id", member!.memberId)
          .eq("request_stage", "ownership")
          .is("customer_code", null)
          .is("account_number", null)
          .is("lease", null)
          .select("id")
          .maybeSingle();
        if (!updated.data)
          return fail("The request changed. Refresh your wallet.", 409);
        await table().delete().eq("proof", proof);
        return reply({ stage: "verified" });
      }
      return reply({ stage: "sms_ready" });
    }
    if (action === "sms") {
      if (!["sms_ready", "sms"].includes(row.stage)) return expired();
      if (row.stage === "sms" && Date.now() - Date.parse(row.sent_at) < 60000)
        return fail("Wait one minute before requesting another SMS.", 429);
      const to = smsPhone(phone);
      for (const bucket of [to, email, proof])
        if (!(await allowAuthRequest("member-sms:" + bucket, 3)))
          return limited();
      const pin = await sendRegistrationPin(to);
      if (!pin)
        return fail(
          "We couldn’t send the SMS. Check the number and try again.",
          503,
        );
      const r = await step({
        stage: "sms",
        pin_id: pin,
        sent_at: future(0),
        expires_at: future(5),
      })
        .eq("sent_at", row.sent_at)
        .select("proof")
        .maybeSingle();
      return r.data ? reply({ stage: "sms" }) : expired();
    }
    if (row.stage !== "sms" || !row.pin_id) return expired();
    if (!(await allowAuthRequest("member-check:" + proof, 5))) return limited();
    const result = await verifyOTP({ pinId: row.pin_id, pin: code });
    if (!result.success || !result.verified)
      return fail("Invalid SMS code. Check the latest message.");
    const saved = await step({
      stage: "verified",
      pin_id: null,
      expires_at: future(15),
    })
      .eq("pin_id", row.pin_id)
      .select("proof")
      .maybeSingle();
    return saved.data ? reply({ stage: "verified" }) : expired();
  } catch {
    return fail(
      "Verification is temporarily unavailable. Try again shortly.",
      503,
    );
  }
}
