export type AuthNotice = "signed_in" | "signed_out";
const key = "trustcoop-auth-notice-v1";
export function queueAuthNotice(kind: AuthNotice, path: string) {
  try {
    sessionStorage.setItem(
      key,
      JSON.stringify({ kind, path, createdAt: Date.now() }),
    );
  } catch {
    /* Navigation must still complete when storage is blocked. */
  }
}
export function consumeAuthNotice(
  path: string,
  now = Date.now(),
): AuthNotice | null {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const value = JSON.parse(raw);
    if (
      !value ||
      !["signed_in", "signed_out"].includes(value.kind) ||
      typeof value.createdAt !== "number" ||
      value.createdAt > now ||
      now - value.createdAt > 30000
    ) {
      sessionStorage.removeItem(key);
      return null;
    }
    if (value.path !== path) return null;
    sessionStorage.removeItem(key);
    return value.kind;
  } catch {
    try {
      sessionStorage.removeItem(key);
    } catch {}
    return null;
  }
}
