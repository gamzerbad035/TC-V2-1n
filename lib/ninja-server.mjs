// Server-only transport, also used by the isolated sandbox smoke test.
import { ninjaLink } from "./ninja-url.mjs";
const spec = {
  name: "CoovantaOS member identity v1",
  id_types: ["nin"],
  selfie_required: true,
  liveness_required: true,
  selfie_threshold: 85,
  liveness_threshold: 90,
  rules: {
    allow_transposed_names: true,
    accept_score: 0.95,
    review_score: 0.6,
    fields: ["first_name", "last_name", "date_of_birth"].map((field) => ({
      field,
      source: "business",
      required: true,
      match: field === "date_of_birth" ? "date" : "name",
    })),
  },
  branding: { display_name: "CoovantaOS", primary_color: "#124DD7" },
};
export function validFlow(f) {
  return (
    f &&
    /^vf_[a-zA-Z0-9_-]+$/.test(f.id) &&
    f.name === spec.name &&
    f.id_types?.length === 1 &&
    f.id_types[0] === "nin" &&
    f.selfie_required === true &&
    f.liveness_required === true &&
    f.selfie_threshold >= 85 &&
    f.liveness_threshold >= 90 &&
    f.rules?.accept_score >= 0.95 &&
    !f.global_aml &&
    !f.local_aml &&
    !f.redirect_url &&
    !f.webhook_url &&
    f.rules.fields?.length === 3 &&
    spec.rules.fields.every((x) =>
      f.rules.fields.some(
        (y) =>
          x.field === y.field &&
          y.source === "business" &&
          y.required === true &&
          y.match === x.match,
      ),
    )
  );
}
const sessionId = /^vs_[a-zA-Z0-9_-]+$/;
export function ninjaClient(env = process.env) {
  const sandbox =
    env.VERCEL_ENV === "preview" &&
    env.VERCEL_GIT_COMMIT_REF === "feat/ninja-member-kyc";
  if (!sandbox && env.VERCEL_ENV !== "production") return null;
  const key = (
    sandbox ? env.NINJA_SANDBOX_SECRET_KEY : env.NINJA_SECRET_KEY
  )?.trim();
  if (
    !key ||
    !/^sk_\S+$/.test(key) ||
    key.startsWith("sk_sandbox_") !== sandbox
  )
    return null;
  const origin = sandbox
    ? "https://api.sandbox.ninja.boucloud.io"
    : "https://api.ninja.boucloud.io";
  async function call(path, body) {
    const r = await fetch(origin + path, {
      method: body ? "POST" : "GET",
      headers: {
        Authorization: "Bearer " + key,
        "Content-Type": "application/json",
      },
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(12000),
    });
    if (!r.ok) throw Error("Ninja HTTP " + r.status);
    return r.status === 204 ? null : r.json();
  }
  async function flow() {
    const flows = await call("/api/flows");
    if (!Array.isArray(flows) || flows.length >= 100) throw Error("Flow list");
    const matches = flows.filter((x) => x.name === spec.name);
    if (matches.length > 1) throw Error("Multiple flows");
    const f = matches[0] || (await call("/api/flows", spec));
    if (!validFlow(f) || f.sandbox !== sandbox) throw Error("Flow mismatch");
    return f.id;
  }
  return {
    sandbox,
    flow,
    async start(flowId, ref, values) {
      if (!/^vf_[a-zA-Z0-9_-]+$/.test(flowId)) throw Error("Flow ID");
      const link = await call("/api/flows/" + flowId + "/links", {
        customer_ref: ref,
        values,
        send_email: false,
        ttl_hours: 1,
      });
      if (
        !sessionId.test(link.id) ||
        link.status !== "pending" ||
        link.sandbox !== sandbox ||
        !(Date.parse(link.expires_at) > Date.now())
      )
        throw Error("Invalid session");
      return {
        id: link.id,
        url: ninjaLink(link.url),
        expires: link.expires_at,
      };
    },
    async status(id, flowId, ref) {
      if (!sessionId.test(id)) throw Error("Session ID");
      const x = await call("/api/verifications/" + id);
      if (
        x.id !== id ||
        x.flow_id !== flowId ||
        x.customer_ref !== ref ||
        x.sandbox !== sandbox
      )
        throw Error("Unmatched verification");
      if (["cancelled", "expired", "failed"].includes(x.status))
        return "failed";
      if (x.status !== "completed") return "pending";
      if (x.id_type !== "nin") throw Error("Wrong document");
      if (x.outcome === "review") return "review";
      if (x.outcome !== "verified") return "failed";
      // Ninja's verified verdict includes liveness on our locked flow. Require
      // the separate face score and refuse an explicitly low liveness score.
      if (
        !(x.face_score >= 85) ||
        (x.liveness_score != null && !(x.liveness_score >= 90)) ||
        !spec.rules.fields.every(({ field }) =>
          x.fields?.some(
            (y) =>
              y.field === field &&
              ["exact", "exact_swapped"].includes(y.match) &&
              y.score === 1,
          ),
        )
      )
        return "review";
      return "verified";
    },
    async smoke() {
      if (!sandbox) throw Error("Sandbox only");
      const test = await call("/api/identity/identify", {
        mode: "verify",
        idType: "nin",
        idNumber: "77777777777",
        firstName: "James",
        lastName: "Bond",
        dateOfBirth: "1975-01-01",
      });
      if (test?.verified !== true) throw Error("Sandbox identity");
      const id = await flow(),
        ref = "test-" + crypto.randomUUID();
      const link = await this.start(id, ref, {
        first_name: "James",
        last_name: "Bond",
        date_of_birth: "1975-01-01",
      });
      try {
        if ((await this.status(link.id, id, ref)) !== "pending")
          throw Error("Sandbox pending");
      } finally {
        await call("/api/verifications/" + link.id + "/cancel", {});
      }
    },
  };
}
