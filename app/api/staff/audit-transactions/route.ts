import { staffLegacyRead } from "@/lib/staff-legacy-read";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  return staffLegacyRead(request, "transactions", "transactions", false);
}
