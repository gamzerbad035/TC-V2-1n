// Read-only production check. Never emit account identifiers, URLs, response
// bodies or credentials. A Meta outage must not block a CoovantaOS deploy.
import { createHmac } from "node:crypto";

async function check() {
  const token = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
  const secret = process.env.META_APP_SECRET;
  const version = process.env.WHATSAPP_GRAPH_API_VERSION || "v27.0";
  if (
    process.env.VERCEL_ENV !== "production" ||
    !secret ||
    !token ||
    !/^v\d+\.\d+$/.test(version)
  )
    return;
  const proof = createHmac("sha256", secret).update(token).digest("hex");
  const get = async (path) => {
    const response = await fetch(
      "https://graph.facebook.com/" + version + path,
      {
        headers: { Authorization: "Bearer " + token },
        signal: AbortSignal.timeout(5000),
        redirect: "error",
        cache: "no-store",
      },
    );
    const json = await response.json();
    const code = json?.error?.code;
    if (!response.ok)
      console.warn(
        "WhatsApp preflight HTTP",
        response.status,
        "Meta",
        Number.isInteger(code) && code > 0 && code < 100000000
          ? code
          : "unavailable",
      );
    return response.ok ? json : null;
  };
  if (!(await get("/me?fields=id&appsecret_proof=" + proof))?.id) return;
  console.info("WhatsApp preflight identity verified");
  const result = await get("/me/permissions?appsecret_proof=" + proof);
  if (Array.isArray(result?.data))
    console.info(
      "WhatsApp preflight messaging permission",
      result.data.some(
        (p) =>
          p.permission === "whatsapp_business_messaging" &&
          p.status === "granted",
      )
        ? "granted"
        : "not listed",
    );
}
check().catch(() => console.warn("WhatsApp preflight unavailable"));
