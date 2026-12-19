// Only managed catalogue URLs and previously supported hosted images.
export function validPhotoUrl(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 2000) return false;
  if (
    /^\/api\/upload\?photo=[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(
      value,
    )
  )
    return true;
  try {
    return /^https?:\/\//i.test(value) && !!new URL(value).hostname;
  } catch {
    return false;
  }
}
