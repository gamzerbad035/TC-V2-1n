import { memberSavingsAction } from "@/lib/member-savings-action";
export async function POST(
  request: Request,
  { params }: { params: Promise<{ planId: string }> },
) {
  return memberSavingsAction(request, (await params).planId, "withdraw");
}
