import { BASE_DOMAIN, localHost } from "@/lib/cooperative-domain-policy";

export type CookieChoice = "essential" | "analytics";
const publicPages = new Set(["/", "/contact", "/terms", "/privacy"]);
const lifetime = 180 * 24 * 60 * 60;

export function publicWebsite(url: URL) {
  return (
    (url.hostname === BASE_DOMAIN ||
      url.hostname === "www." + BASE_DOMAIN ||
      localHost(url.host)) &&
    publicPages.has(url.pathname)
  );
}

function name() {
  return location.protocol === "https:"
    ? "__Host-coovanta_privacy_v1"
    : "coovanta_privacy_v1";
}

export function readChoice(): CookieChoice | null {
  try {
    const prefix = name() + "=";
    const values = document.cookie
      .split(";")
      .map((c) => c.trim())
      .filter((c) => c.startsWith(prefix));
    if (values.length !== 1) return null;
    const value = values[0].slice(prefix.length);
    return value === "essential" || value === "analytics" ? value : null;
  } catch {
    return null;
  }
}

export function saveChoice(choice: CookieChoice) {
  try {
    const secure = location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${name()}=${choice}; Path=/; Max-Age=${lifetime}; SameSite=Lax${secure}`;
    return readChoice() === choice;
  } catch {
    return false;
  }
}

// The script can outlive its component during client-side navigation.
// Check each event again, including after a withdrawal in another tab.
export function filterPageView(event: {
  type: "pageview" | "event";
  url: string;
}) {
  if (event.type !== "pageview" || readChoice() !== "analytics") return null;
  try {
    const page = new URL(location.href);
    const url = new URL(event.url, page);
    if (
      !publicWebsite(page) ||
      url.origin !== page.origin ||
      url.pathname !== page.pathname
    )
      return null;
    return { type: "pageview" as const, url: url.origin + url.pathname };
  } catch {
    return null;
  }
}
