import { downloadRecords } from "@/lib/reporting/export";
export function GET(request: Request) {
  return downloadRecords(request, "report");
}
