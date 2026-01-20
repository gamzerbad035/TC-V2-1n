import { type NextRequest, NextResponse } from "next/server"
import { sendEmail, emailTemplates } from "@/lib/email"

export async function POST(request: NextRequest) {
  try {
    const { to, cooperativeName, adminName, cooperativeId, temporaryPassword } = await request.json()

    const emailContent = emailTemplates.cooperativeCredentials({
      adminName,
      cooperativeName,
      cooperativeId,
      email: to,
      temporaryPassword,
      loginUrl: `${process.env.NEXT_PUBLIC_SITE_URL || "https://trustcoopapp.com"}/auth/login`,
    })

    const result = await sendEmail({
      to,
      subject: emailContent.subject,
      html: emailContent.html,
      tags: [
        { name: "type", value: "credentials" },
        { name: "cooperative", value: cooperativeId },
      ],
    })

    if (!result.success) {
      // Fallback: Log to console if email fails
      console.log("=".repeat(60))
      console.log("📧 EMAIL CREDENTIALS (Fallback - Email service failed)")
      console.log("=".repeat(60))
      console.log("TO:", to)
      console.log("COOPERATIVE:", cooperativeName)
      console.log("ADMIN NAME:", adminName)
      console.log("COOPERATIVE ID:", cooperativeId)
      console.log("TEMPORARY PASSWORD:", temporaryPassword)
      console.log("=".repeat(60))

      return NextResponse.json({
        success: true,
        message: "Credentials logged to console (Email service unavailable)",
        emailSent: false,
      })
    }

    return NextResponse.json({
      success: true,
      message: "Credentials sent successfully via email",
      emailSent: true,
      messageId: result.messageId,
    })
  } catch (error) {
    console.error("Error sending email:", error)
    return NextResponse.json({ error: "Failed to send email" }, { status: 500 })
  }
}
