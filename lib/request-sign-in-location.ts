"use client";
import {
  sanitizeSignInLocation,
  type SignInLocation,
} from "./sign-in-location";
const KEY = "trustcoop-sign-in-location";
/** Called only from a sign-in submit action, after the visible disclosure. */
export async function requestSignInLocation(): Promise<SignInLocation> {
  const location = await new Promise<SignInLocation>((resolve) => {
    if (!navigator.geolocation || !window.isSecureContext) {
      resolve({ status: "unsupported" });
      return;
    }
    let finished = false;
    const finish = (result: SignInLocation) => {
      if (!finished) {
        finished = true;
        clearTimeout(timer);
        resolve(result);
      }
    };
    const timer = setTimeout(() => finish({ status: "timeout" }), 8000);
    try {
      navigator.geolocation.getCurrentPosition(
        ({ coords }) =>
          finish(
            sanitizeSignInLocation({
              status: "granted",
              latitude: coords.latitude,
              longitude: coords.longitude,
              accuracy_m: coords.accuracy,
              captured_at: new Date().toISOString(),
            }),
          ),
        (error) =>
          finish({
            status:
              error.code === 1
                ? "denied"
                : error.code === 3
                  ? "timeout"
                  : "unavailable",
          }),
        { enableHighAccuracy: false, timeout: 5000, maximumAge: 60000 },
      );
    } catch {
      finish({ status: "unavailable" });
    }
  });
  try {
    sessionStorage.setItem(
      KEY,
      JSON.stringify({ location, expires: Date.now() + 10 * 60000 }),
    );
  } catch {
    /* Storage is optional. */
  }
  return location;
}
export function pendingSignInLocation(): SignInLocation {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) || "null");
    if (saved?.expires > Date.now())
      return sanitizeSignInLocation(saved.location);
    clearSignInLocation();
    return { status: "not_requested" };
  } catch {
    return { status: "not_requested" };
  }
}
export function clearSignInLocation() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* Storage is optional. */
  }
}
