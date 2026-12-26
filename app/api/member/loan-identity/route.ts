import { identityRoute } from "@/lib/loan-identity";
export const dynamic = "force-dynamic";
export function GET(req: Request) {
  return identityRoute(req, "member");
}
export function POST(req: Request) {
  return identityRoute(req, "member");
}
