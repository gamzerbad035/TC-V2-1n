export interface SignInLocation {
  status:
    | "granted"
    | "denied"
    | "timeout"
    | "unavailable"
    | "unsupported"
    | "not_requested";
  latitude?: number;
  longitude?: number;
  accuracy_m?: number;
  captured_at?: string;
}
export function sanitizeSignInLocation(
  value: unknown,
  now = Date.now(),
): SignInLocation {
  if (!value || typeof value !== "object") return { status: "not_requested" };
  const v = value as Record<string, unknown>;
  if (
    [
      "denied",
      "timeout",
      "unavailable",
      "unsupported",
      "not_requested",
    ].includes(String(v.status))
  )
    return { status: v.status as SignInLocation["status"] };
  const time =
    typeof v.captured_at === "string" ? Date.parse(v.captured_at) : NaN;
  if (
    v.status !== "granted" ||
    typeof v.latitude !== "number" ||
    !Number.isFinite(v.latitude) ||
    Math.abs(v.latitude) > 90 ||
    typeof v.longitude !== "number" ||
    !Number.isFinite(v.longitude) ||
    Math.abs(v.longitude) > 180 ||
    typeof v.accuracy_m !== "number" ||
    !Number.isFinite(v.accuracy_m) ||
    v.accuracy_m <= 0 ||
    v.accuracy_m > 100000 ||
    !Number.isFinite(time) ||
    time > now + 60000 ||
    now - time > 10 * 60000
  )
    return { status: "unavailable" };
  return {
    status: "granted",
    latitude: Math.round(v.latitude * 100) / 100,
    longitude: Math.round(v.longitude * 100) / 100,
    accuracy_m: Math.max(1500, Math.round(v.accuracy_m / 100) * 100),
    captured_at: new Date(time).toISOString(),
  };
}
export function signInDetails(body: unknown) {
  const location = sanitizeSignInLocation(
    body && typeof body === "object"
      ? ((body as Record<string, unknown>).signInLocation ??
          (body as Record<string, unknown>).loginLocation)
      : null,
  );
  return { login_location: { ...location, source: "browser_reported" } };
}
export function isSignInEvent(event: string) {
  return /^(login\.|cooperative\.login|staff\.(?:login|mfa)|member\.login)/.test(
    event,
  );
}
