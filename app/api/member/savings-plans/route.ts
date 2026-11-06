export { POST } from "../savings/route";
export const dynamic = "force-dynamic";
import { GET as savings } from "../savings/route";
import { NextResponse } from "next/server";
export async function GET() {
  const response = await savings();
  const body = await response.json();
  return NextResponse.json(response.ok ? { plans: body.savingsPlans } : body, {
    status: response.status,
  });
}
