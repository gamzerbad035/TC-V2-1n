import {
  readAuthCookie,
  writeAuthCookie,
  clearAuthCookie,
} from "@/lib/auth-cookie-options";
import {
  createHmac,
  randomInt,
  randomUUID,
  timingSafeEqual,
} from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { allowAuthRequest } from "@/lib/auth-actions";
import { sendEmail } from "@/lib/email";
import { registrationCodeEmail } from "@/lib/cooperative-registration-email";
const cookieName = "trustcoop_registration_email";
function key() {
  const value = process.env.JWT_SECRET;
  if (!value || value.length < 32)
    throw Error("Email verification is temporarily unavailable.");
  return new TextEncoder().encode(value);
}
function digest(id: string, email: string, code: string) {
  return createHmac("sha256", key())
    .update(`${id}:${email}:${code}`)
    .digest("hex");
}
async function read() {
  try {
    const token = (await readAuthCookie(await cookies(), cookieName))?.value;
    if (!token) return null;
    return (
      await jwtVerify(token, key(), {
        algorithms: ["HS256"],
        issuer: "trustcoop-registration",
        audience: "email-verification",
      })
    ).payload;
  } catch {
    return null;
  }
}
async function write(payload: Record<string, unknown>) {
  const token = await new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer("trustcoop-registration")
    .setAudience("email-verification")
    .setIssuedAt()
    .setExpirationTime("10m")
    .sign(key());
  await writeAuthCookie(await cookies(), cookieName, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 600,
  });
}
export async function sendRegistrationCode(email: string) {
  key();
  if (!(await allowAuthRequest(`registration-code-send:${email}`, 5)))
    throw Error("Too many requests. Please try again later.");
  const id = randomUUID(),
    code = String(randomInt(100000, 1000000));
  const result = await sendEmail({ to: email, ...registrationCodeEmail(code) });
  if (!result.success)
    throw Error("The code could not be sent. Please try again.");
  await write({ id, email, digest: digest(id, email, code), verified: false });
}
export async function verifyRegistrationCode(email: string, code: string) {
  const p = await read();
  if (
    !p ||
    p.email !== email ||
    typeof p.id !== "string" ||
    typeof p.digest !== "string" ||
    !/^\d{6}$/.test(code)
  )
    return false;
  if (!(await allowAuthRequest(`registration-code-verify:${p.id}`, 5)))
    return false;
  const actual = Buffer.from(digest(p.id, email, code), "hex"),
    expected = Buffer.from(p.digest, "hex");
  if (expected.length !== actual.length || !timingSafeEqual(actual, expected))
    return false;
  await write({ id: p.id, email, verified: true });
  return true;
}
export async function registrationEmailVerified(email: string) {
  const p = await read();
  return p?.verified === true && p.email === email;
}
export async function clearRegistrationEmail() {
  await writeAuthCookie(await cookies(), cookieName, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}
export async function registrationAttempt(email: string) {
  const p = await read();
  return p?.verified === true && p.email === email && typeof p.id === "string"
    ? p.id
    : null;
}

export async function verifyRegistrationPhone(
  email: string,
  raw: string,
  code?: string,
) {
  const { smsPhone } = await import("@/lib/sms-policy");
  const phone = smsPhone(raw);
  const p = await read();
  if (
    !phone ||
    !p ||
    p.email !== email ||
    p.verified !== true ||
    typeof p.id !== "string"
  )
    return "expired";
  const { sendRegistrationPin, verifyOTP } = await import("@/lib/sms");
  if (code === undefined) {
    if (typeof p.sentAt === "number" && Date.now() - p.sentAt < 60000)
      return "limit";
    for (const id of [p.id, email, phone]) {
      if (!(await allowAuthRequest("registration-sms:" + id, 3)))
        return "limit";
    }
    const pinId = await sendRegistrationPin(phone);
    if (!pinId) return "unavailable";
    await write({
      id: p.id,
      email,
      verified: true,
      phone,
      pinId,
      sentAt: Date.now(),
    });
    return "sent";
  }
  if (
    p.phone !== phone ||
    typeof p.pinId !== "string" ||
    typeof p.sentAt !== "number" ||
    Date.now() - p.sentAt >= 300000 ||
    !/^\d{6}$/.test(code)
  )
    return "invalid";
  if (!(await allowAuthRequest("registration-pin:" + p.pinId, 3)))
    return "limit";
  const result = await verifyOTP({ pinId: p.pinId, pin: code });
  if (!result.verified) return "invalid";
  await write({ id: p.id, email, verified: true, phone, phoneVerified: true });
  return "verified";
}
export async function registrationPhoneVerified(email: string, raw: string) {
  const { smsPhone } = await import("@/lib/sms-policy");
  const p = await read();
  return (
    !!p &&
    p.verified === true &&
    p.email === email &&
    p.phoneVerified === true &&
    !!p.phone &&
    p.phone === smsPhone(raw)
  );
}
