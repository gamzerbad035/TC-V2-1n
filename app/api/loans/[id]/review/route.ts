import { ownerLoanDecision } from "@/lib/owner-loan-decision";
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return ownerLoanDecision(request, params);
}
export const POST = PATCH;
