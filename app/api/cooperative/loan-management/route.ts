import { loanWorkflow } from "@/lib/loan-workflow";
export const dynamic = "force-dynamic";
export function GET(request: Request) {
  return loanWorkflow(request, "owner");
}
export function POST(request: Request) {
  return loanWorkflow(request, "owner");
}
