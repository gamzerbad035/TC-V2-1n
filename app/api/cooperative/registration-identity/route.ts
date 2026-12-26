import { cookies } from "next/headers";
import { allowAuthRequest } from "@/lib/auth-actions";
import { registrationAttempt } from "@/lib/cooperative-email-code";
import { normalizeEmail } from "@/lib/auth-input";
import { beginTest, testStatus, sandboxConfig } from "@/lib/prembly-sandbox";
const reply = (body: object, status = 200) =>
  Response.json(body, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
export async function GET() {
  return reply({ provider: "prembly", sandbox: !!sandboxConfig() });
}
export async function POST(req: Request) {
  const c = sandboxConfig();
  if (!c) return reply({ error: "Sandbox is disabled." }, 404);
  const fail = () =>
    reply({ error: "Check your application details and try again." }, 400);
  if (
    req.headers.get("origin") !== new URL(req.url).origin ||
    !req.headers.get("content-type")?.startsWith("application/json")
  )
    return fail();
  try {
    const raw = await req.text();
    if (raw.length > 2048) return fail();
    const b = JSON.parse(raw),
      email = normalizeEmail(b?.email);
    if (
      !email ||
      !["start", "status"].includes(b.action) ||
      typeof b.name !== "string" ||
      b.name.trim().length < 3 ||
      b.name.length > 150 ||
      typeof b.date !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(b.date) ||
      b.testOnly !== true
    )
      return fail();
    const attempt = await registrationAttempt(email);
    if (!attempt)
      return reply({ error: "Verify your email again to continue." }, 403);
    if (
      !(await allowAuthRequest(
        "registration-prembly:" + b.action + ":" + email,
        b.action === "start" ? 3 : 20,
      ))
    )
      return reply({ error: "Please wait before trying again." }, 429);
    const subject = { attempt, email, name: b.name, date: b.date };
    const jar = await cookies();
    const cookie = "__Host-coovanta-prembly-preview";
    if (b.action === "status") {
      const result = await testStatus(c, subject, jar.get(cookie)?.value);
      return reply({ result });
    }
    const { url, receipt } = await beginTest(c, subject);
    jar.set(cookie, receipt, {
      httpOnly: true,
      secure: true,
      path: "/",
      sameSite: "strict",
      maxAge: 600,
    });
    return reply({ url });
  } catch {
    return reply(
      {
        error:
          "The test could not be confirmed. Check the configured sandbox flow and try again.",
      },
      503,
    );
  }
}
