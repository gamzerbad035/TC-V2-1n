import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { premblyLink } from "./prembly-link";
const base = "https://api.prembly.com/api/v1/workflows/sessions/";
const validId = (s: unknown): s is string =>
  typeof s === "string" && /^[-a-zA-Z0-9_]{1,180}$/.test(s);

export function sandboxConfig() {
  const key = process.env.PREMBLY_SANDBOX_SECRET_KEY?.trim();
  const flow = process.env.PREMBLY_SANDBOX_WORKFLOW_ID?.trim();
  if (
    process.env.VERCEL_ENV !== "preview" ||
    process.env.VERCEL_GIT_COMMIT_REF !== "feat/cooperative-verification" ||
    !key?.startsWith("test_sk_") ||
    key.length <= 8 ||
    !flow ||
    !/^wf_[a-zA-Z0-9_-]{1,128}$/.test(flow)
  )
    return null;
  return { key, flow };
}
type Config = NonNullable<ReturnType<typeof sandboxConfig>>;
type Subject = { attempt: string; email: string; name: string; date: string };
async function request(c: Config, path: string, body?: Record<string, string>) {
  const res = await fetch(base + path, {
    method: body ? "POST" : "GET",
    headers: { "X-API-Key": c.key, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) throw Error("Prembly unavailable");
  const reply = await res.json();
  if (reply?.status !== true || !reply.data)
    throw Error("Invalid provider response");
  return reply.data;
}
// Bind the provider session to the verified application, without forwarding
// applicant data to the sandbox. Only the server issues this short-lived proof.
function tag(c: Config, s: Subject, id: string, until: string) {
  return createHmac("sha256", c.key)
    .update(
      JSON.stringify([
        "coovanta-prembly-v1",
        c.flow,
        s.attempt,
        s.email,
        s.name,
        s.date,
        id,
        until,
      ]),
    )
    .digest("base64url");
}
export async function beginTest(c: Config, s: Subject) {
  const data = await request(c, "initiate/", {
    workflow_id: c.flow,
    first_name: "Test",
    last_name: "Applicant",
    email: "sandbox@example.com",
  });
  const id = data.session_id;
  if (!validId(id)) throw Error("Invalid provider session");
  const until = String(Date.now() + 600000);
  return {
    url: premblyLink(data.session_url || data.link),
    receipt: [id, until, tag(c, s, id, until)].join("."),
  };
}
export async function testStatus(c: Config, s: Subject, receipt?: string) {
  const parts = receipt?.split(".") ?? [];
  const [id, until, signature] = parts;
  if (
    parts.length !== 3 ||
    !validId(id) ||
    !/^\d{13}$/.test(until) ||
    Date.now() >= Number(until) ||
    !/^[A-Za-z0-9_-]{43}$/.test(signature) ||
    !timingSafeEqual(Buffer.from(signature), Buffer.from(tag(c, s, id, until)))
  )
    return "expired";
  const d = await request(c, encodeURIComponent(id) + "/");
  if (
    d.session_id !== id ||
    (d.workflow_id && d.workflow_id !== c.flow) ||
    (d.workflow?.workflow_id && d.workflow.workflow_id !== c.flow)
  )
    return "review";
  if (d.is_expired === true || d.status === "expired") return "expired";
  const state = d.effective_status || d.status;
  if (
    d.is_paused ||
    d.manual_review_reason ||
    [state, d.process_status, d.status].some((x) =>
      [
        "manual_review",
        "pending_review",
        "rejected",
        "failed",
        "cancelled",
      ].includes(x),
    )
  )
    return "review";
  if (
    state === "completed" &&
    d.status === "completed" &&
    d.overall_result !== false &&
    (!d.process_status || d.process_status === "completed")
  )
    return "completed";
  if (
    ["pending", "in_progress", "initiated", "created", "started"].includes(
      state,
    )
  )
    return "pending";
  return "review";
}
