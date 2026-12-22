import { operations } from "@/lib/operations/server";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  return operations(request, "member");
}
export async function POST(request: Request) {
  return operations(request, "member");
}
