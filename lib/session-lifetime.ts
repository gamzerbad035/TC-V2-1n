/** Absolute lifetime: background refresh and activity never extend a sign-in. */
export const SESSION_SECONDS = 12 * 60 * 60;
export const SESSION_MS = SESSION_SECONDS * 1000;
export function sessionDeadline(payload: { iat?: unknown; exp?: unknown }) {
  if (
    typeof payload.iat !== "number" ||
    !Number.isFinite(payload.iat) ||
    typeof payload.exp !== "number" ||
    !Number.isFinite(payload.exp)
  )
    return 0;
  return Math.min(payload.exp * 1000, payload.iat * 1000 + SESSION_MS);
}
export function sessionWithinLimit(
  payload: { iat?: unknown; exp?: unknown },
  now = Date.now(),
) {
  return (
    typeof payload.iat === "number" &&
    payload.iat * 1000 <= now + 30_000 &&
    sessionDeadline(payload) > now
  );
}
