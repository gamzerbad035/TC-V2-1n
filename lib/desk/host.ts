export function deskHost() {
  const host = process.env.SUPPORT_DESK_HOST || "";
  // Longer than the 40-character cooperative label limit.
  return /^desk-[a-f0-9]{40}\.coovantaos\.com\.ng$/.test(host) ? host : "";
}
export function staffHost(host: string) {
  return !!host && host === deskHost();
}
