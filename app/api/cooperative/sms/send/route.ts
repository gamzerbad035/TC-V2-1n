import {staffSubscriptionActive} from "@/lib/staff-permissions";
import { recordAdminEvent } from "@/lib/console/server";
import { type NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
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
    const supabase = createAdminClient();
    const {
      organizationId: submittedOrg,
      title,
      message,
      sendToAll,
      memberIds,
      manualPhones,
    } = await request.json();
    const organizationId = actor.organizationId;
    if (submittedOrg && submittedOrg !== organizationId)
      return NextResponse.json(
        { error: "Organization mismatch" },
        { status: 403 },
      );
    if (
      (title !== undefined &&
        (typeof title !== "string" || title.length > 200)) ||
      typeof message !== "string" ||
      !message.trim() ||
      message.length > 1600 ||
      (memberIds !== undefined &&
        (!Array.isArray(memberIds) ||
          memberIds.some((id: unknown) => typeof id !== "string"))) ||
      (manualPhones !== undefined &&
        (!Array.isArray(manualPhones) ||
          manualPhones.length > 500 ||
          manualPhones.some(
            (phone: unknown) =>
              typeof phone !== "string" || !isValidPhone(phone),
          )))
    )
      return NextResponse.json(
        { error: "Enter a valid message and recipient list." },
        { status: 400 },
      );
    if (!manualPhones?.length && !sendToAll && !memberIds?.length)
      return NextResponse.json(
        { error: "Choose at least one recipient." },
        { status: 400 },
      );

    // Get Termii credentials
    const termiiApiKey = process.env.TERMII_API_KEY;
    const termiiSenderId = process.env.TERMII_SENDER_ID;

    if (!termiiApiKey) {
      return NextResponse.json(
        { error: "SMS delivery is unavailable. Contact platform support." },
        { status: 500 },
      );
    }

    if (!termiiSenderId) {
      return NextResponse.json(
        { error: "SMS delivery is unavailable. Contact platform support." },
        { status: 500 },
      );
    }

    const phoneNumbers: { phone: string; name: string }[] = [];

    // If manual phones provided
    if (manualPhones && manualPhones.length > 0) {
      for (const phone of manualPhones) {
        phoneNumbers.push({ phone, name: "Manual Entry" });
      }
    } else {
      // Get target members from database
      let membersQuery = supabase
        .from("members")
        .select("id, phone, full_name")
        .eq("organization_id", organizationId)
        .in("status", ["active", "approved"]);

      if (!sendToAll && memberIds && memberIds.length > 0) {
        membersQuery = membersQuery.in("id", memberIds);
      }

      const { data: members, error: membersError } = await membersQuery;

      if (membersError) {
        return NextResponse.json(
          { error: "Failed to fetch members: " + membersError.message },
          { status: 500 },
        );
      }

      if (members) {
        for (const member of members) {
          if (member.phone && isValidPhone(member.phone)) {
            phoneNumbers.push({ phone: member.phone, name: member.full_name });
          }
        }
      }
    }

    if (phoneNumbers.length === 0) {
      return NextResponse.json(
        {
          error:
            "No valid phone numbers found. Ensure members have valid Nigerian phone numbers (e.g., 08012345678).",
        },
        { status: 400 },
      );
    }

    let successCount = 0;
    let failedCount = 0;
    const failedNumbers: string[] = [];
    const errors: string[] = [];

    for (const recipient of phoneNumbers) {
      try {
        const formattedPhone = formatPhoneNumber(recipient.phone);

        const response = await fetch("https://api.ng.termii.com/api/sms/send", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            to: formattedPhone,
            from: termiiSenderId,
            sms: message,
            type: "plain",
            channel: "generic",
            api_key: termiiApiKey,
          }),
        });

        const data = await response.json();

        if (
          response.ok &&
          (data.code === "ok" ||
            (typeof data.message_id === "string" && data.message_id.length > 0))
        ) {
          successCount++;
        } else {
          failedCount++;
          failedNumbers.push(recipient.phone);
          errors.push(
            `${recipient.phone}: ${data.message || JSON.stringify(data)}`,
          );
        }
      } catch (error) {
        failedCount++;
        failedNumbers.push(recipient.phone);
        errors.push(
          `${recipient.phone}: ${error instanceof Error ? error.message : "Network error"}`,
        );
      }
    }

    const historySaved = await recordAdminEvent(
      request,
      actor,
      "sms.dispatch",
      successCount > 0 ? "success" : "failure",
      {
        title: title || "SMS notification",
        message,
        status:
          successCount > 0
            ? failedCount > 0
              ? "partial"
              : "accepted"
            : "failed",
        target_audience: `${phoneNumbers.length} recipients`,
        accepted_count: successCount,
        failed_count: failedCount,
      },
    );

    return NextResponse.json({
      success: successCount > 0,
      recipientCount: successCount,
      historySaved,
      warning: historySaved
        ? undefined
        : "SMS results could not be saved to activity history. Do not resend successful messages.",
      failedCount,
      failedNumbers,
      errors: errors.length > 0 ? errors.slice(0, 5) : undefined, // Return first 5 errors
      message:
        successCount > 0
          ? `SMS accepted by the provider for ${successCount} recipient(s)${failedCount > 0 ? `. ${failedCount} failed.` : ""}`
          : `Failed to send SMS. ${errors[0] || "Unknown error"}`,
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Failed to send SMS",
        success: false,
      },
      { status: 500 },
    );
  }
}

function isValidPhone(phone: string): boolean {
  const cleaned = phone.replace(/\D/g, "");
  if (cleaned.length === 11 && cleaned.startsWith("0")) return true;
  if (cleaned.length === 13 && cleaned.startsWith("234")) return true;
  if (cleaned.length === 10) return true;
  return false;
}

function formatPhoneNumber(phone: string): string {
  let cleaned = phone.replace(/\D/g, "");

  if (cleaned.startsWith("0")) {
    cleaned = "234" + cleaned.substring(1);
  }

  if (!cleaned.startsWith("234") && cleaned.length === 10) {
    cleaned = "234" + cleaned;
  }

  return cleaned;
}
