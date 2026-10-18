export function normalizeEmail(value: unknown) {
  if (typeof value !== "string") return ""
  const email = value.trim().toLowerCase()
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : ""
}
export function validPassword(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length >= 8 &&
    new TextEncoder().encode(value).length <= 72 &&
    /[A-Z]/.test(value) &&
    /[a-z]/.test(value) &&
    /[0-9]/.test(value) &&
    /[^A-Za-z0-9]/.test(value)
  )
}
export function siteUrl() {
  const value = process.env.NEXT_PUBLIC_SITE_URL
  if (!value) throw new Error("NEXT_PUBLIC_SITE_URL is required")
  const url = new URL(value)
  if (!["http:", "https:"].includes(url.protocol)) throw new Error("Invalid site URL")
  return url.origin
}
