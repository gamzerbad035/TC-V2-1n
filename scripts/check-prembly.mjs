// Opt-in smoke test. Use only on the verification preview with a test key.
// Never print provider bodies, session links, receipts, identifiers or credentials.
import { build } from "esbuild";
if (
  process.env.VERCEL_ENV !== "preview" ||
  process.env.VERCEL_GIT_COMMIT_REF !== "feat/cooperative-verification"
)
  process.exit(0);
const compiled = await build({
  entryPoints: ["lib/prembly-sandbox.ts"],
  bundle: true,
  platform: "node",
  format: "esm",
  write: false,
  plugins: [
    {
      name: "allow-server-module-in-node",
      setup(b) {
        b.onResolve({ filter: /^server-only$/ }, () => ({
          path: "server-only",
          namespace: "server",
        }));
        b.onLoad({ filter: /.*/, namespace: "server" }, () => ({
          contents: "",
        }));
      },
    },
  ],
});
const api = await import(
  "data:text/javascript;base64," +
    Buffer.from(compiled.outputFiles[0].contents).toString("base64")
);
const c = api.sandboxConfig();
if (!c) throw Error("Prembly sandbox configuration missing");
try {
  const subject = {
    attempt: crypto.randomUUID(),
    email: "sandbox@example.com",
    name: "Test Applicant",
    date: "1990-01-01",
  };
  const session = await api.beginTest(c, subject);
  const result = await api.testStatus(c, subject, session.receipt);
  if (result !== "pending") throw Error();
  console.log(
    "Prembly sandbox test passed: created hosted session and confirmed pending status",
  );
} catch {
  throw Error(
    "Prembly sandbox test failed. Check workflow and key configuration.",
  );
}
