import { type NextRequest, NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { organizationId, title, message, sendToAll, memberIds, manualPhones, senderName } = await request.json()

    // Verify user is admin
    const { data: orgAdmin } = await supabase
      .from("organization_admins")
      .select("id")
      .eq("user_id", user.id)
      .eq("organization_id", organizationId)
      .maybeSingle()

    if (!orgAdmin) {
      return NextResponse.json({ error: "Not authorized" }, { status: 403 })
    }

    // Get Termii credentials
    const termiiApiKey = process.env.TERMII_API_KEY
    const termiiSenderId = process.env.TERMII_SENDER_ID

    if (!termiiApiKey) {
      return NextResponse.json(
        { error: "TERMII_API_KEY not configured. Add it in the Vars section of v0 sidebar." },
        { status: 500 },
      )
    }

    if (!termiiSenderId) {
      return NextResponse.json(
        { error: "TERMII_SENDER_ID not configured. Add it in the Vars section of v0 sidebar." },
        { status: 500 },
      )
    }

    const phoneNumbers: { phone: string; name: string }[] = []

    // If manual phones provided
    if (manualPhones && manualPhones.length > 0) {
      for (const phone of manualPhones) {
        phoneNumbers.push({ phone, name: "Manual Entry" })
      }
    } else {
      // Get target members from database
      let membersQuery = supabase
        .from("members")
        .select("id, phone, full_name")
        .eq("organization_id", organizationId)
        .eq("status", "active")

      if (!sendToAll && memberIds && memberIds.length > 0) {
        membersQuery = membersQuery.in("id", memberIds)
      }

      const { data: members, error: membersError } = await membersQuery

      if (membersError) {
        return NextResponse.json({ error: "Failed to fetch members: " + membersError.message }, { status: 500 })
      }

      if (members) {
        for (const member of members) {
          if (member.phone && isValidPhone(member.phone)) {
            phoneNumbers.push({ phone: member.phone, name: member.full_name })
          }
        }
      }
    }

    if (phoneNumbers.length === 0) {
      return NextResponse.json(
        {
          error: "No valid phone numbers found. Ensure members have valid Nigerian phone numbers (e.g., 08012345678).",
        },
        { status: 400 },
      )
    }

    let successCount = 0
    let failedCount = 0
    const failedNumbers: string[] = []
    const errors: string[] = []

    for (const recipient of phoneNumbers) {
      try {
        const formattedPhone = formatPhoneNumber(recipient.phone)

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
        })

        const data = await response.json()

        if (response.ok && (data.code === "ok" || data.message_id || data.balance)) {
          successCount++
        } else {
          failedCount++
          failedNumbers.push(recipient.phone)
          errors.push(`${recipient.phone}: ${data.message || JSON.stringify(data)}`)
        }
      } catch (error) {
        failedCount++
        failedNumbers.push(recipient.phone)
        errors.push(`${recipient.phone}: ${error instanceof Error ? error.message : "Network error"}`)
      }
    }

    // Save to broadcast_messages table
    const { error: saveError } = await supabase.from("broadcast_messages").insert({
      organization_id: organizationId,
      title: title || "SMS Notification",
      message,
      message_type: "sms",
      sender_id: user.id,
      sender_name: senderName,
      target_audience:
        manualPhones?.length > 0
          ? `${manualPhones.length} Manual Numbers`
          : sendToAll
            ? "All Members"
            : `${memberIds?.length || 0} Selected Members`,
      target_member_ids: memberIds || [],
      send_sms: true,
      send_email: false,
      status: successCount > 0 ? "sent" : "failed",
      sent_at: new Date().toISOString(),
    })

    // Don't fail if saving history fails
    if (saveError) {
      console.error("Failed to save SMS history:", saveError)
    }

    return NextResponse.json({
      success: successCount > 0,
      recipientCount: successCount,
      failedCount,
      failedNumbers,
      errors: errors.length > 0 ? errors.slice(0, 5) : undefined, // Return first 5 errors
      message:
        successCount > 0
          ? `SMS sent to ${successCount} recipient(s)${failedCount > 0 ? `. ${failedCount} failed.` : ""}`
          : `Failed to send SMS. ${errors[0] || "Unknown error"}`,
    })
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Failed to send SMS",
        success: false,
      },
      { status: 500 },
    )
  }
}

function isValidPhone(phone: string): boolean {
  const cleaned = phone.replace(/\D/g, "")
  if (cleaned.length === 11 && cleaned.startsWith("0")) return true
  if (cleaned.length === 13 && cleaned.startsWith("234")) return true
  if (cleaned.length === 10) return true
  return false
}

function formatPhoneNumber(phone: string): string {
  let cleaned = phone.replace(/\D/g, "")

  if (cleaned.startsWith("0")) {
    cleaned = "234" + cleaned.substring(1)
  }

  if (!cleaned.startsWith("234") && cleaned.length === 10) {
    cleaned = "234" + cleaned
  }

  return cleaned
}
