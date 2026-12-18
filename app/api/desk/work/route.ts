import { officer, fail } from "@/lib/desk/server";
import { work } from "@/lib/desk/work";
async function handle(req: Request) {
  try {
    const a = await officer(req);
    if (!a) return fail();
    return await work(req, a);
  } catch {
    return fail("Support data unavailable. Try again.", 503);
  }
}
export const GET = handle;
export const POST = handle;
