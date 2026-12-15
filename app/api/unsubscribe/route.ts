import { createAdminClient } from "@/lib/supabase/server";
export async function POST(request: Request) {
  try {
    const url = new URL(request.url);
    const token = request.headers
      .get("content-type")
      ?.includes("application/json")
      ? (await request.json()).token
      : new URLSearchParams(await request.text()).get("List-Unsubscribe") ===
          "One-Click"
        ? url.searchParams.get("token")
        : null;
    if (
      typeof token !== "string" ||
      !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(token)
    )
      return Response.json({ ok: false }, { status: 400 });
    const { data, error } = await createAdminClient().rpc(
      "unsubscribe_marketing",
      { p_token: token },
    );
    return Response.json(
      { ok: data === true && !error },
      { status: error ? 503 : data ? 200 : 400 },
    );
  } catch {
    return Response.json({ ok: false }, { status: 400 });
  }
}
