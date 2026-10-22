import { ownerLoanDecision } from "@/lib/owner-loan-decision";
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return ownerLoanDecision(request, params, "approve");
}
