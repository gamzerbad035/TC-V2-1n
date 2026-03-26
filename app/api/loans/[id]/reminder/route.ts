import { NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    const { message, staffId, staffName, organizationId, memberPhone, memberName } = await request.json()

    if (!message || !memberPhone) {
      return NextResponse.json({ error: "Message and phone number required" }, { status: 400 })
    }

    const adminClient = createAdminClient()

    // Get loan details
    const { data: loan } = await adminClient.from("loans").select("*").eq("id", id).single()

    if (!loan) {
      return NextResponse.json({ error: "Loan not found" }, { status: 404 })
    }

    // Send SMS via Termii
    const termiiApiKey = process.env.TERMII_API_KEY
    const termiiSenderId = process.env.TERMII_SENDER_ID || "TrustCoop"

    if (termiiApiKey) {
      try {
        const smsResponse = await fetch("https://api.ng.termii.com/api/sms/send", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            api_key: termiiApiKey,
            to: memberPhone.replace(/\D/g, ""),
            from: termiiSenderId,
            sms: message,
            type: "plain",
            channel: "generic",
          }),
        })

        const smsData = await smsResponse.json()

        if (!smsResponse.ok) {
          console.error("SMS send failed:", smsData)
        }
      } catch (smsError) {
        console.error("SMS error:", smsError)
      }
    }

    // Record in broadcast messages
    await adminClient.from("broadcast_messages").insert({
      organization_id: loan.organization_id,
      title: "Loan Payment Reminder",
      message: message,
      message_type: "reminder",
      target_audience: "individual",
      target_member_ids: [loan.member_id],
      sender_name: staffName,
      send_sms: true,
      status: "sent",
      sent_at: new Date().toISOString(),
    })

    // Log activity
    await adminClient.from("staff_activity_logs").insert({
      organization_id: loan.organization_id,
      staff_name: staffName,
      staff_role: "loan_officer",
      action: "Payment Reminder Sent",
      action_category: "communication",
      target_type: "member",
      target_name: memberName,
      details: { loan_id: id, phone: memberPhone },
    })

    return NextResponse.json({ success: true, message: "Reminder sent successfully" })
  } catch (error) {
    console.error("Send reminder error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
