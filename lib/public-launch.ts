// One fixed instant for every device, including after a new production deployment.
export const launchISO = "2027-01-10T23:00:00+01:00";
export const launchAt = Date.parse(launchISO);

export function beforePublicLaunch(
  environment: string | undefined,
  now: number,
) {
  return environment === "production" && now < launchAt;
}

export function clockParts(remainingMs: number) {
  const s = Math.max(0, Math.ceil(remainingMs / 1000));
  return [
    Math.floor(s / 86400),
    Math.floor(s / 3600) % 24,
    Math.floor(s / 60) % 60,
    s % 60,
  ].map((n) => String(n).padStart(2, "0"));
}
