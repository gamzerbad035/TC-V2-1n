import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";

const root = new URL("../", import.meta.url);
const source = (path) => readFileSync(new URL(path, root), "utf8");
const checkPage = (path) => {
  const file = "app" + (path === "/" ? "" : path) + "/page.tsx";
  assert.ok(existsSync(new URL(file, root)), "Missing page " + file);
};

test("public navigation and registration point to existing pages and home sections", () => {
  const landing = readdirSync(new URL("components/landing/", root))
    .filter((name) => name.endsWith(".tsx"))
    .map((name) => source("components/landing/" + name))
    .join("\n");
  const navigation = [
    source("components/landing/site-header.tsx"),
    source("components/landing/site-footer.tsx"),
    source("app/auth/register-org/page.tsx"),
    source("app/auth/registration-success/page.tsx"),
  ].join("\n");
  for (const [, href] of navigation.matchAll(/["'](\/(?!\/)[\w/#?-]*)["']/g)) {
    const { pathname, hash } = new URL(href, "https://coovantaos.com.ng");
    if (pathname.startsWith("/api/")) continue;
    assert.notEqual(pathname, "/auth/login", "Public sign-in requires a cooperative first");
    checkPage(pathname);
    if (hash) assert.ok(landing.includes('id="' + hash.slice(1) + '"'), href);
  }
  checkPage("/pricing");
});

test("cooperative sidebar destinations have page modules", () => {
  const sidebar = source("components/cooperative/cooperative-nav.tsx");
  const paths = [...sidebar.matchAll(/\bpath:\s*"(.*?)"/g)];
  assert.ok(paths.length > 0);
  for (const [, path] of paths) checkPage("/auth/cooperative" + path);
});

test("the website manifest and every declared icon exist", () => {
  const manifest = JSON.parse(source("public/manifest.json"));
  checkPage(manifest.start_url);
  assert.ok(manifest.icons.length);
  for (const { src } of manifest.icons) {
    assert.ok(existsSync(new URL("public" + src, root)), src);
  }
});
