import { type NextRequest, NextResponse } from "next/server"
import { verifyOTP } from "@/lib/sms"
import { createAdminClient } from "@/lib/supabase/server"

export async function POST(request: NextRequest) {
  try {
    const { pinId, pin, phone, memberId, type } = await request.json()

    if (!pinId || !pin) {
      return NextResponse.json({ error: "PIN ID and OTP are required" }, { status: 400 })
    }

    const result = await verifyOTP({ pinId, pin })

    if (result.success && result.verified) {
      // If memberId provided, update member's phone verification status
      if (memberId && phone) {
        const supabase = createAdminClient()
        await supabase
          .from("members")
          .update({
            phone_verified: true,
            phone_verified_at: new Date().toISOString(),
          })
          .eq("id", memberId)
      }

      return NextResponse.json({ success: true, verified: true })
    } else {
      return NextResponse.json(
        {
          success: false,
          verified: false,
          error: result.error || "Invalid OTP",
        },
        { status: 400 },
      )
    }
  } catch (error) {
    console.error("Verify OTP error:", error)
    return NextResponse.json({ error: "Verification failed" }, { status: 500 })
  }
}
