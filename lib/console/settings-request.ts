// The Administrative proxy forwards JSON bodies but only selected headers.
export function settingsRequest(settings: object, revision: string): RequestInit {
  return {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...settings, revision }),
  };
}
