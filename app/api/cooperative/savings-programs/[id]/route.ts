import { saveProgramme } from "@/lib/programme-owner";
export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return saveProgramme(request, (await params).id);
}
export const DELETE = PUT;
