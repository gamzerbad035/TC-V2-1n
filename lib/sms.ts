// Termii SMS utility functions

const TERMII_API_KEY = process.env.TERMII_API_KEY;
const TERMII_SENDER_ID = process.env.TERMII_SENDER_ID || "CoovantaOS";

interface SendSMSParams {
  to: string;
  message: string;
}

interface SendOTPParams {
  to: string;
  channel?: "dnd" | "whatsapp" | "generic";
}

interface VerifyOTPParams {
  pinId: string;
  pin: string;
}

export async function sendSMS({
  to,
  message,
}: SendSMSParams): Promise<{ success: boolean; error?: string }> {
  if (!TERMII_API_KEY) {
    console.error(
      "[v0] TERMII_API_KEY is not configured in environment variables",
    );
    return {
      success: false,
      error: "SMS service not configured - TERMII_API_KEY missing",
    };
  }

  try {
    // Format phone number (ensure it starts with country code)
    const formattedPhone = formatPhoneNumber(to);

    const payload = {
      to: formattedPhone,
      from: TERMII_SENDER_ID,
      sms: message,
      type: "plain",
      channel: "generic",
      api_key: TERMII_API_KEY,
    };

    const response = await fetch("https://api.ng.termii.com/api/sms/send", {
      method: "POST",
      signal: AbortSignal.timeout(10000),
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const data = await response.json();

    if (response.ok && (data.code === "ok" || data.message_id)) {
      return { success: true };
    } else {
      console.error("SMS provider rejected delivery", {
        status: response.status,
      });
      return {
        success: false,
        error: data.message || `Failed to send SMS (${response.status})`,
      };
    }
  } catch (error) {
    console.error("[v0] SMS send exception:", error);
    return { success: false, error: "Failed to send SMS - network error" };
  }
}

export async function sendOTP({
  to,
  channel = "generic",
}: SendOTPParams): Promise<{
  success: boolean;
  pinId?: string;
  error?: string;
}> {
  if (!TERMII_API_KEY) {
    console.error("[v0] TERMII_API_KEY is not configured");
    return { success: false, error: "SMS service not configured" };
  }

  try {
    const formattedPhone = formatPhoneNumber(to);

    const response = await fetch("https://api.ng.termii.com/api/sms/otp/send", {
      method: "POST",
      signal: AbortSignal.timeout(10000),
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        api_key: TERMII_API_KEY,
        message_type: "NUMERIC",
        to: formattedPhone,
        from: TERMII_SENDER_ID,
        channel,
        pin_attempts: 3,
        pin_time_to_live: 10, // 10 minutes
        pin_length: 6,
        pin_placeholder: "< 1234 >",
        message_text:
          "Your CoovantaOS verification code is < 1234 >. Valid for 10 minutes.",
        pin_type: "NUMERIC",
      }),
    });

    const data = await response.json();

    if (response.ok && data.pinId) {
      return { success: true, pinId: data.pinId };
    } else {
      console.error("[v0] Termii OTP error:", data);
      return { success: false, error: data.message || "Failed to send OTP" };
    }
  } catch (error) {
    console.error("[v0] OTP send error:", error);
    return { success: false, error: "Failed to send OTP" };
  }
}

export async function verifyOTP({ pinId, pin }: VerifyOTPParams): Promise<{
  success: boolean;
  verified: boolean;
  error?: string;
}> {
  if (!TERMII_API_KEY) {
    return {
      success: false,
      verified: false,
      error: "SMS service not configured",
    };
  }

  try {
    const response = await fetch(
      "https://api.ng.termii.com/api/sms/otp/verify",
      {
        method: "POST",
        signal: AbortSignal.timeout(10000),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          api_key: TERMII_API_KEY,
          pin_id: pinId,
          pin,
        }),
      },
    );

    const data = await response.json();

    if (response.ok && data.verified === true) {
      return { success: true, verified: true };
    } else if (data.verified === false) {
      return {
        success: true,
        verified: false,
        error: "Invalid or expired OTP",
      };
    } else {
      return {
        success: false,
        verified: false,
        error: data.message || "Verification failed",
      };
    }
  } catch (error) {
    console.error("[v0] OTP verify error:", error);
    return { success: false, verified: false, error: "Verification failed" };
  }
}

function formatPhoneNumber(phone: string): string {
  // Remove all non-digit characters
  let cleaned = phone.replace(/\D/g, "");

  // If starts with 0, replace with 234 (Nigeria)
  if (cleaned.startsWith("0")) {
    cleaned = "234" + cleaned.substring(1);
  }

  // If doesn't start with country code, add 234
  if (!cleaned.startsWith("234") && cleaned.length === 10) {
    cleaned = "234" + cleaned;
  }

  return cleaned;
}
