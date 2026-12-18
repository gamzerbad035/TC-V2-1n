import { supportHandlers } from "@/lib/support-chat";
import { audit, officer, fail } from "@/lib/desk/server";
async function handle(req: Request) {
  try {
    const a = await officer(req, "live");
    if (!a) return fail();
    const handlers = supportHandlers("platform", async () => ({
      id: a.id,
      name: a.name,
      org: null,
      portal: "platform",
    }));
    if (req.method === "GET") return handlers.GET(req);
    const data = await req
      .clone()
      .json()
      .catch(() => null);
    if (data?.action === "resolve" && !a.permissions.includes("resolve"))
      return fail();
    const response = await handlers.POST(req);
    if (response.ok) await audit(a, "Live support · " + data.action, data.id);
    return response;
  } catch {
    return fail("Live support unavailable.", 503);
  }
}
export const GET = handle;
export const POST = handle;
