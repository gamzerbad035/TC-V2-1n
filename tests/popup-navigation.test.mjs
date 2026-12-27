import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { build } from "esbuild";
const { outputFiles } = await build({
  stdin: {
    contents: `export * from "./lib/popup";export {campaignInput} from "./lib/engagement";export {portalHref,applicationPathname} from "./lib/portal-domains"`,
    resolveDir: process.cwd(),
    loader: "ts",
  },
  bundle: true,
  platform: "node",
  format: "esm",
  write: false,
});
const { campaignInput, eligiblePopup, portalHref, applicationPathname } =
  await import(
    "data:text/javascript;base64," +
      Buffer.from(outputFiles[0].contents).toString("base64")
  );
const popup = {
  kind: "popup",
  title: "Registration opens",
  body: "See our plans",
  audience: "public",
  starts_at: "2026-01-01",
  ends_at: "2099-01-01",
  config: {
    cta: "plans",
    delay: 2,
    duration: 15,
    frequency: "daily",
    placement: "both",
    image: "deabc888-4582-4040-9041-010203040506.jpg",
    alt: "Cooperative members",
    highlights: ["  New plans  ", "", "Savings"],
  },
};
test("Popup configuration admits only known fields and uploaded image names", () => {
  const row = campaignInput({
    ...popup,
    config: { ...popup.config, secret: "private" },
  });
  assert.deepEqual(row.config, {
    ...popup.config,
    highlights: ["New plans", "Savings"],
  });
  for (const change of [
    { delay: -1 },
    { delay: 121 },
    { duration: 1 },
    { duration: 301 },
    { frequency: "always" },
    { image: "https://other.invalid/x.jpg" },
    { alt: "" },
    { highlights: ["a", "b", "c", "d"] },
    { highlights: ["x".repeat(81)] },
    { cta: "javascript:bad" },
    { placement: "admin" },
  ])
    assert.throws(() =>
      campaignInput({ ...popup, config: { ...popup.config, ...change } }),
    );
  assert.deepEqual(campaignInput({ ...popup, kind: "banner" }).config, {
    cta: "plans",
  });
});
test("Legacy popups stay home-only. Daily, session and page rules respect dismissals.", () => {
  const now = Date.now(),
    recent = String(now - 7200000);
  assert.equal(eligiblePopup({}, "home", null, now), true);
  assert.equal(eligiblePopup({}, "contact", null, now), false);
  assert.equal(eligiblePopup({}, "home", "1", now), false);
  assert.equal(eligiblePopup(popup.config, "contact", recent, now), false);
  assert.equal(
    eligiblePopup(popup.config, "contact", String(now - 86400000), now),
    true,
  );
  assert.equal(eligiblePopup({ frequency: "page" }, "home", recent, now), true);
  assert.equal(
    eligiblePopup({ frequency: "session" }, "dashboard", recent, now),
    false,
  );
});
test("Sidebar and search use full pages, leaving one preview trigger in the toolbar", () => {
  const nav = readFileSync(
    "components/cooperative/cooperative-nav.tsx",
    "utf8",
  );
  assert.equal(nav.match(/<InboxButton\b/g)?.length, 1);
  assert.match(nav, /label=\{"Inbox, " \+ count/);
  assert.match(nav, /path: "\/inbox"/);
  assert.match(nav, /href=\{href\}/);
  const host = "unity.coovantaos.com.ng";
  assert.equal(
    portalHref("/auth/cooperative/inbox", "https://" + host),
    "/inbox",
  );
  assert.equal(applicationPathname(host, "/inbox"), "/auth/cooperative/inbox");
  assert.match(
    readFileSync("app/auth/cooperative/inbox/page.tsx", "utf8"),
    /<CooperativeInbox/,
  );
  assert.match(
    readFileSync("app/auth/super_admin/popups/page.tsx", "utf8"),
    /await requirePlatformActor\(\)/,
  );
});
test("A stable outer suspense boundary keeps the current page during navigation", () => {
  const layout = readFileSync("app/layout.tsx", "utf8");
  assert.match(layout, /<Suspense fallback=\{<AppLoading \/>\}>\{children\}/);
  for (const dir of [
    "",
    "auth/",
    "auth/super_admin/",
    "auth/cooperative/",
    "member/",
    "staff/",
  ])
    assert.equal(existsSync("app/" + dir + "loading.tsx"), false);
  assert.doesNotMatch(
    readFileSync("components/shared/page-loading.tsx", "utf8"),
    /min-h-dvh|fixed inset-0|brand-splash/,
  );
});
