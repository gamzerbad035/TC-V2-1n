// Presentation only. Keep the original role for authorization and filtering.
export function displayRole(role: string) {
  return /^super[ _-]?admin(?:istrator)?$/i.test(role) ? "Administrative" : role;
}
