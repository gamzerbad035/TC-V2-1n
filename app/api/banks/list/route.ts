import { NextResponse } from "next/server"

export async function GET() {
  try {
    const secretKey = process.env.PAYSTACK_SECRET_KEY

    if (!secretKey) {
      return NextResponse.json({ error: "Payment system not configured" }, { status: 400 })
    }

    const res = await fetch("https://api.paystack.co/bank?country=nigeria", {
      headers: {
        Authorization: `Bearer ${secretKey}`,
      },
    })

    const data = await res.json()

    if (!data.status) {
      return NextResponse.json({ error: "Could not fetch banks" }, { status: 400 })
    }

    return NextResponse.json({
      success: true,
      banks: data.data.map((bank: any) => ({
        name: bank.name,
        code: bank.code,
      })),
    })
  } catch (error) {
    console.error("[Banks List] Error:", error)
    return NextResponse.json({ error: "Failed to fetch banks" }, { status: 500 })
  }
}
