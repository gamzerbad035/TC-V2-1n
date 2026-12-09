export const BASE_DOMAIN = (process.env.NEXT_PUBLIC_BASE_DOMAIN || "coovantaos.com.ng").toLowerCase();
export const RESERVED_SUBDOMAINS = [
  "www",
  "admin",
  "member",
  "members",
  "staff",
  "cooperative",
  "cooperatives",
  "api",
  "app",
  "auth",
  "account",
  "accounts",
  "support",
  "help",
  "mail",
  "email",
  "smtp",
  "imap",
  "pop",
  "ns",
  "ns1",
  "ns2",
  "cdn",
  "static",
  "assets",
  "status",
  "billing",
  "payments",
  "webhooks",
  "dev",
  "test",
  "staging",
  "preview",
  "localhost",
  "security",
  "console",
  "dashboard",
  "portal",
] as const;
export function validCooperativeSubdomain(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[a-z][a-z0-9-]{1,38}[a-z0-9]$/.test(value) &&
    !RESERVED_SUBDOMAINS.includes(value as any) &&
    !value.startsWith("console-")
  );
}
export function tenantSubdomain(host: string) {
  const value = host.toLowerCase();
  if (!value.endsWith("." + BASE_DOMAIN)) return null;
  const label = value.slice(0, -BASE_DOMAIN.length - 1);
  return validCooperativeSubdomain(label) ? label : null;
}
export function privateAdminHostShape(host: string) {
  return host.startsWith("console-") && host.endsWith("." + BASE_DOMAIN) && /^console-[a-f0-9]{32}$/.test(host.slice(0, -BASE_DOMAIN.length - 1));
}
export function productionHost(host: string) {
  return (
    host === BASE_DOMAIN ||
    host.endsWith("." + BASE_DOMAIN) ||
    ["tcs-ystem.vercel.app", "v0-tcs-ystem.vercel.app"].includes(host)
  );
}
export function localHost(host: string) {
  return /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);
}
