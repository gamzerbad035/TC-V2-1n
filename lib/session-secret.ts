/** Application session keys are deliberately separate from Supabase signing keys. */
export function sessionSecret(kind: "member" | "staff" | "super-admin") {
  const name = kind === "super-admin" ? "SUPER_ADMIN_JWT_SECRET" : "JWT_SECRET"
  const secret = process.env[name]
  if (!secret || secret.length < 32) throw new Error(`${name} must contain at least 32 characters`)
  return new TextEncoder().encode(secret)
}
export const SESSION_ISSUER = "trustcoop"
