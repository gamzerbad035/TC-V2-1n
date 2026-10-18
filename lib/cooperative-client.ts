import { cooperativeActor } from "@/lib/console/server";
import { createAdminClient, createClient } from "@/lib/supabase/server";
export async function createCooperativeClient() {
  const actor = await cooperativeActor();
  if (!actor) throw new Error("Cooperative administrator required");
  const native = await createClient();
  const db = createAdminClient();
  return { from: db.from.bind(db), rpc: db.rpc.bind(db), auth: native.auth, actor };
}
