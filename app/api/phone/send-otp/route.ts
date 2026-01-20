import { type NextRequest, NextResponse } from "next/server"
import { sendOTP } from "@/lib/sms"

export async function POST(request: NextRequest) {
  try {
    const { phone } = await request.json()

    if (!phone) {
      return NextResponse.json({ error: "Phone number is required" }, { status: 400 })
    }

    const result = await sendOTP({ to: phone })

    if (result.success && result.pinId) {
      return NextResponse.json({ success: true, pinId: result.pinId })
    } else {
      return NextResponse.json({ error: result.error || "Failed to send OTP" }, { status: 500 })
    }
  } catch (error) {
    console.error("Send OTP error:", error)
    return NextResponse.json({ error: "Failed to send OTP" }, { status: 500 })
  }
}
