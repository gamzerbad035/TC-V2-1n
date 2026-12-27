import { createAdminClient } from "@/lib/supabase/server";
import { smsParts, smsPhone } from "@/lib/sms-policy";
import { randomUUID } from "node:crypto";

export function termiiReady() {
  return (
    !!process.env.TERMII_API_KEY?.trim() &&
    process.env.TERMII_SENDER_ID?.trim() === "N-Alert" &&
    (!process.env.VERCEL_ENV || process.env.VERCEL_ENV === "production")
  );
}
export async function smsUsage(org: string): Promise<number | null> {
  try {
    const { data, error } = await createAdminClient().rpc("member_sms_usage", {
      p_org: org,
    });
    return !error && Number.isSafeInteger(data) && data >= 0 ? data : null;
  } catch {
    return null;
  }
}
async function post(path: string, params: Record<string, unknown>) {
  const response = await fetch("https://api.ng.termii.com/api/sms/" + path, {
    method: "POST",
    signal: AbortSignal.timeout(8000),
    redirect: "error",
    cache: "no-store",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ...params,
      api_key: process.env.TERMII_API_KEY!.trim(),
    }),
  });
  const data = await response.json().catch(() => null);
  return { response, data };
}

type Result = {
  state: "accepted" | "rejected" | "unknown";
  providerId?: string;
  pinId?: string;
};
async function deliver(phone: string, message?: string): Promise<Result> {
  const base = {
    to: phone,
    from: process.env.TERMII_SENDER_ID!.trim(),
    channel: "dnd",
  };
  try {
    const { response, data } =
      message !== undefined
        ? await post("send", {
            ...base,
            sms: message,
            type: smsParts(message).unicode ? "unicode" : "plain",
          })
        : await post("otp/send", {
            ...base,
            pin_attempts: 3,
            pin_time_to_live: 5,
            pin_length: 6,
            pin_placeholder: "< 123456 >",
            message_text:
              "Your CoovantaOS code is < 123456 >. Expires in 5 minutes. Do not share it.",
            pin_type: "NUMERIC",
          });
    if (response.status >= 500 || response.status === 408)
      return { state: "unknown" };
    if (
      !response.ok ||
      data?.error ||
      (data?.code &&
        !["ok", "success", "200"].includes(String(data.code).toLowerCase())) ||
      Number(data?.status) >= 400
    )
      return { state: "rejected" };
    const raw = data?.message_id_str || data?.message_id;
    const providerId =
      typeof raw === "string" && raw.trim() && raw.length <= 180
        ? raw.trim()
        : Number.isSafeInteger(raw)
          ? String(raw)
          : undefined;
    const pinId = data?.pinId || data?.pin_id;
    if (message === undefined) {
      if (typeof pinId === "string" && pinId.length > 0 && pinId.length <= 180)
        return { state: "accepted", providerId, pinId };
    } else if (providerId) return { state: "accepted", providerId };
    return { state: "unknown" };
  } catch {
    return { state: "unknown" };
  }
}
type Request =
  | { org: string; key: string; phones: string[]; message: string }
  | { org: string; key: string; phones: [string]; message?: undefined };
export async function sendMemberTexts(input: Request) {
  if (!termiiReady())
    return {
      error: "Member SMS is unavailable. Contact support.",
      status: 503,
    } as const;
  const { org, key, phones, message } = input;
  const units = message === undefined ? 1 : smsParts(message).units;
  if (
    !units ||
    !phones.length ||
    phones.length > 500 ||
    phones.some((p) => !p || smsPhone(p) !== p) ||
    new Set(phones).size !== phones.length
  )
    return { error: "Invalid SMS request.", status: 400 } as const;
  const db = createAdminClient();
  const { data, error } = await db.rpc("reserve_member_sms", {
    p_org: org,
    p_key: key,
    p_kind: message === undefined ? "otp" : "notice",
    p_count: phones.length,
    p_units: units,
  });
  if (error)
    return {
      error: "SMS allowance unavailable. Try again later.",
      status: 503,
    } as const;
  if (data === "blocked")
    return {
      error: "An active Standard or Premium subscription is required.",
      status: 403,
    } as const;
  if (data === "limit")
    return {
      error: "This exceeds your cooperative’s remaining monthly SMS units.",
      status: 429,
    } as const;
  if (data === "duplicate")
    return {
      error: "Already submitted. Check SMS history before sending again.",
      status: 409,
    } as const;
  if (data !== "reserved")
    return { error: "Unable to reserve SMS units.", status: 503 } as const;

  let next = 0,
    accepted = 0,
    rejected = 0,
    unknown = 0,
    tracking = true,
    pinId: string | undefined;
  const stop = Date.now() + 95000;
  async function worker() {
    while (next < phones.length && Date.now() < stop) {
      const i = next++;
      const result = await deliver(phones[i], message);
      if (result.state === "accepted") accepted++;
      else if (result.state === "rejected") rejected++;
      else unknown++;
      if (result.pinId) pinId = result.pinId;
      try {
        const saved = await db
          .from("member_sms_units")
          .update({
            state: result.state,
            provider_id: result.providerId ?? null,
          })
          .eq("organization_id", org)
          .eq("dispatch_key", key)
          .eq("position", i)
          .eq("state", "reserved")
          .select("position")
          .single();
        if (saved.error || !saved.data) tracking = false;
      } catch {
        tracking = false;
      }
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(10, phones.length) }, worker),
  );
  if (next < phones.length) {
    rejected += phones.length - next;
    try {
      const released = await db
        .from("member_sms_units")
        .update({ state: "rejected" })
        .eq("organization_id", org)
        .eq("dispatch_key", key)
        .gte("position", next)
        .eq("state", "reserved");
      if (released.error) tracking = false;
    } catch {
      tracking = false;
    }
  }
  return { accepted, rejected, unknown, tracking, pinId, units };
}
export async function sendOTP(params: { org: string; to: string }) {
  return sendMemberTexts({
    org: params.org,
    phones: [smsPhone(params.to)],
    key: "otp-" + randomUUID(),
  });
}
export async function verifyOTP({
  pinId,
  pin,
}: {
  pinId: string;
  pin: string;
}) {
  if (!termiiReady()) return { success: false, verified: false };
  const { response, data } = await post("otp/verify", { pin_id: pinId, pin });
  const verified =
    response.ok &&
    !data?.error &&
    (!data?.pinId || data.pinId === pinId) &&
    (data?.verified === true ||
      (typeof data?.verified === "string" &&
        data.verified.toLowerCase() === "true"));
  return { success: response.ok, verified };
}

// Registration predates the cooperative and cannot use an organisation's SMS units.
export async function sendRegistrationPin(phone: string) {
  if (!termiiReady() || !phone || smsPhone(phone) !== phone) return null;
  const result = await deliver(phone);
  return result.state === "accepted" ? result.pinId : null;
}
