import { NextResponse } from "next/server"
export async function POST() {
  return NextResponse.json({ error: "Password delivery is disabled. Use registration or password recovery." }, { status: 410 })
}
