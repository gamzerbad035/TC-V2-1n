import { createAdminClient } from "@/lib/supabase/server";
import { createHash, randomBytes } from "node:crypto";
import { staffHost } from "./host";
import type { Officer, Right } from "./policy";
export const cookieName = "__Host-coovanta_desk";
export const token = () => randomBytes(32).toString("hex");
export const digest = (value: string) =>
  createHash("sha256").update(value).digest("hex");
export const until = (seconds: number) =>
  new Date(Date.now() + seconds * 1000).toISOString();
export const json = (data: object, status = 200) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
export const fail = (error = "Access denied.", status = 403) =>
  json({ error }, status);
export const fields =
  "id,seat,name,title,email,state,permissions,revision,last_seen,invite_until";
export const cleared = {
  session_hash: null,
  session_until: null,
  challenge: null,
  code_hash: null,
  code_until: null,
};
export function validRequest(req: Request) {
  const host = req.headers.get("host")?.toLowerCase() || "";
  return (
    staffHost(host) &&
    (req.method === "GET" ||
      (req.method === "POST" &&
        req.headers.get("origin") === "https://" + host &&
        req.headers.get("content-type")?.split(";")[0] === "application/json"))
  );
}
export async function officer(
  req: Request,
  right?: Right,
): Promise<Officer | null> {
  if (!validRequest(req)) return null;
  const value = req.headers
    .get("cookie")
    ?.split(/;\s*/)
    .find((x) => x.startsWith(cookieName + "="))
    ?.slice(cookieName.length + 1);
  if (!value || !/^[a-f0-9]{64}$/.test(value)) return null;
  const { data, error } = await createAdminClient()
    .from("desk_officers")
    .select(fields)
    .eq("session_hash", digest(value))
    .eq("state", "active")
    .gt("session_until", until(0))
    .maybeSingle();
  if (error) throw Error();
  if (!data || (right && !data.permissions.includes(right))) return null;
  return data as Officer;
}
export async function audit(
  a: { id: string; name: string },
  action: string,
  reference?: string | number,
) {
  const { error } = await createAdminClient()
    .from("desk_events")
    .insert({
      actor: a.id,
      actor_name: a.name,
      action,
      reference: reference ? String(reference) : null,
    });
  if (error)
    console.error("Support activity could not be recorded", error.code);
}
