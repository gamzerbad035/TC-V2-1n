import { memberSavingsAction } from "@/lib/member-savings-action";
export const dynamic = "force-dynamic";
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return memberSavingsAction(request, (await params).id, "withdraw");
}
