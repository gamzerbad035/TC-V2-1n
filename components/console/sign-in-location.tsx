import { sanitizeSignInLocation } from "@/lib/sign-in-location";
// Historic coordinates remain readable; freshness is checked when accepting a login payload.
export function SignInLocation({ value }: { value: unknown }) {
  const raw = value as { captured_at?: string } | undefined;
  const location = sanitizeSignInLocation(
    value,
    raw?.captured_at ? Date.parse(raw.captured_at) : 0,
  );
  if (location.status === "granted")
    return (
      <span className="mt-2 block max-w-52 font-sans text-[10px] leading-5 text-slate-500">
        {location.latitude?.toFixed(2)}, {location.longitude?.toFixed(2)}
        <br />
        Browser-reported location · approximate (
        {((location.accuracy_m || 1500) / 1000).toFixed(1)} km)
      </span>
    );
  const text = {
    denied: "Location permission declined",
    timeout: "Location request timed out",
    unavailable: "Location unavailable",
    unsupported: "Location unsupported on this connection",
    not_requested: "Location not recorded",
  }[location.status];
  return (
    <span className="mt-2 block font-sans text-[10px] text-slate-400">
      {text}
    </span>
  );
}
