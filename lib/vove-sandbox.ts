import "server-only";
import { createHmac } from "node:crypto";

export function sandboxConfig() {
  const key = process.env.VOVE_SANDBOX_API_KEY?.trim();
  const flow = process.env.VOVE_SANDBOX_FLOW_ID?.trim();
  const publicKey = process.env.VOVE_SANDBOX_PUBLIC_KEY?.trim();
  if (
    process.env.VERCEL_ENV !== "preview" ||
    process.env.VERCEL_GIT_COMMIT_REF !== "feat/cooperative-verification" ||
    !key ||
    !flow ||
    !publicKey ||
    /^(?:vove_)?(?:live|prod)_/i.test(key)
  )
    return null;
  return { key, flow, publicKey };
}
type Config = NonNullable<ReturnType<typeof sandboxConfig>>;
type Subject = { attempt: string; email: string; name: string; date: string };
const words = (s: string) =>
  s.normalize("NFKC").trim().toLowerCase().split(/\s+/).sort().join(" ");
export function subjectRef(c: Config, s: Subject) {
  return (
    "coop-test-" +
    createHmac("sha256", c.key)
      .update(
        JSON.stringify([c.flow, s.attempt, s.email, words(s.name), s.date]),
      )
      .digest("hex")
      .slice(0, 40)
  );
}
async function call(c: Config, path: string, body?: Record<string, string>) {
  const r = await fetch("https://api.voveid.net/v2/" + path, {
    method: body ? "POST" : "GET",
    headers: { "x-api-key": c.key, "Content-Type": "application/json" },
    ...(body && { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(10000),
    cache: "no-store",
    redirect: "error",
  });
  if (!r.ok) throw Error("Verification unavailable");
  return r.json();
}
export async function beginTest(c: Config, s: Subject) {
  const data = await call(c, "sessions", {
    refId: subjectRef(c, s),
    flowId: c.flow,
  });
  if (data?.success !== true || typeof data.token !== "string" || !data.token)
    throw Error("Missing session");
  const link = new URL("https://web.voveid.net/");
  link.searchParams.set("authToken", data.token);
  link.searchParams.set("publicKey", c.publicKey);
  link.searchParams.set("environment", "Sandbox");
  return link.href;
}
// A hosted journey never grants access. Only return a coarse sandbox result.
// Configure mandatory liveness and NIN extraction + face matching in the pinned flow.
export async function testStatus(c: Config, s: Subject) {
  const refId = subjectRef(c, s);
  const data = await call(c, "users/" + encodeURIComponent(refId));
  if (data?.refId !== refId || data.flowId !== c.flow) return "review";
  if (data.status !== "successful")
    return ["pending", "in_progress", "created", "started"].includes(
      data.status,
    )
      ? "pending"
      : "review";
  const list = data.governmentRegistryChecks;
  if (!Array.isArray(list) || list.length !== 1) return "review";
  const n = list[0];
  if (
    n?.country !== "NG" ||
    n.registry !== "NIN" ||
    n.status !== "completed" ||
    n.result?.outcome !== "verified" ||
    n.result.verificationStatus !== "verified" ||
    n.result.verificationReason !== "face_match_verified"
  )
    return "review";
  const d = n.data;
  if (
    !d ||
    typeof d.firstName !== "string" ||
    !d.firstName ||
    typeof d.lastName !== "string" ||
    !d.lastName ||
    d.dateOfBirth !== s.date
  )
    return "review";
  const name = [d.firstName, d.middleName, d.lastName]
    .filter(Boolean)
    .join(" ");
  return words(s.name) === words(name) ? "matched" : "review";
}
