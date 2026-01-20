import { NextResponse } from "next/server"

export async function POST(request: Request) {
  try {
    const { accountNumber, bankCode, organizationId } = await request.json()

    if (!accountNumber || !bankCode) {
      return NextResponse.json({ error: "Account number and bank code required" }, { status: 400 })
    }

    const secretKey = process.env.PAYSTACK_SECRET_KEY

    if (!secretKey) {
      return NextResponse.json({ error: "Payment system not configured" }, { status: 400 })
    }

    const res = await fetch(
      `https://api.paystack.co/bank/resolve?account_number=${accountNumber}&bank_code=${bankCode}`,
      {
        headers: {
          Authorization: `Bearer ${secretKey}`,
        },
      },
    )

    const data = await res.json()

    if (!data.status) {
      return NextResponse.json({ error: data.message || "Could not verify account" }, { status: 400 })
    }

    return NextResponse.json({
      success: true,
      accountName: data.data.account_name,
      accountNumber: data.data.account_number,
    })
  } catch (error) {
    console.error("[Bank Verify] Error:", error)
    return NextResponse.json({ error: "Failed to verify account" }, { status: 500 })
  }
}
