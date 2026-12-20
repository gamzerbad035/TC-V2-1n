import { downloadRecords } from "@/lib/reporting/export";
export async function GET(
  request: Request,
  { params }: { params: Promise<{ type: string }> },
) {
  return downloadRecords(request, (await params).type);
}
