import {staffSubscriptionActive} from "@/lib/staff-permissions";
import { type NextRequest, NextResponse } from "next/server";

import { staffOwner } from "@/lib/staff-owner";
import { getSubscriptionLimits } from "@/lib/utils/subscription-access";

export async function POST(request: NextRequest) {
  try {
    const actor = await staffOwner();
    if (!actor)
      return NextResponse.json(
        { error: "Cooperative administrator required" },
        { status: 401 },
      );
    if (
      !staffSubscriptionActive(actor.organization) || !getSubscriptionLimits(actor.organization.subscription_plan as any)
        .hasSMSNotifications
    )
      return NextResponse.json(
        { error: "Upgrade your plan to use SMS messaging." },
        { status: 403 },
      );
    const termiiApiKey = process.env.TERMII_API_KEY;
    const termiiSenderId = process.env.TERMII_SENDER_ID;

    if (!termiiApiKey || !termiiSenderId) {
      return NextResponse.json(
        {
          success: false,
          error: "SMS service not configured",
          missing: {
            apiKey: !termiiApiKey,
            senderId: !termiiSenderId,
          },
        },
        { status: 400 },
      );
    }

    const { phone, message } = await request.json();

    if (
      typeof phone !== "string" ||
      !/^(0\d{10}|(?:\+?234)\d{10}|\d{10})$/.test(
        phone.replace(/[\s()-]/g, ""),
      ) ||
      (message !== undefined &&
        (typeof message !== "string" || message.length > 1600))
    )
      return NextResponse.json(
        { error: "Enter a valid Nigerian phone number and message." },
        { status: 400 },
      );

    // Format phone number
    let formattedPhone = phone.replace(/\D/g, "");
    if (formattedPhone.startsWith("0")) {
      formattedPhone = "234" + formattedPhone.substring(1);
    }
    if (!formattedPhone.startsWith("234") && formattedPhone.length === 10) {
      formattedPhone = "234" + formattedPhone;
    }

    console.log("[v0] Test SMS - Formatted phone:", formattedPhone);
    console.log("[v0] Test SMS - Sender ID:", termiiSenderId);
    console.log("[v0] Test SMS - API Key exists:", !!termiiApiKey);

    const response = await fetch("https://api.ng.termii.com/api/sms/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        to: formattedPhone,
        from: termiiSenderId,
        sms: message || "Test message from CoovantaOS",
        type: "plain",
        channel: "generic",
        api_key: termiiApiKey,
      }),
    });

    const data = await response.json();
    console.log("[v0] Test SMS - Termii response:", data);

    return NextResponse.json({
      success: response.ok && (data.code === "ok" || data.message_id),
      status: response.status,
      response: data,
      formattedPhone,
    });
  } catch (error) {
    console.error("[v0] Test SMS error:", error);
    return NextResponse.json(
      {
        success: false,
        error:
          error instanceof Error ? error.message : "Failed to send test SMS",
      },
      { status: 500 },
    );
  }
}
