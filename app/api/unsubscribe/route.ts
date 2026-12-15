import { createAdminClient } from "@/lib/supabase/server";
export async function POST(request: Request) {
  const token = (await request.json()).token;
  if (typeof token !== "string" || !/^[a-f0-9-]{36}$/i.test(token))
    return Response.json({ ok: false }, { status: 400 });
  const { error } = await createAdminClient()
    .from("engagement_preferences")
    .update({ subscribed: false, updated_at: new Date().toISOString() })
    .eq("token", token)
    .select("user_id")
    .single();
  return Response.json({ ok: !error }, { status: error ? 400 : 200 });
}
