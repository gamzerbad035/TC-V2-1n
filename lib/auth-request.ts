/** Login mutations are never replayed or followed to another origin. */
export async function authRequest(
  path: string,
  options: RequestInit,
): Promise<Response> {
  if (!path.startsWith("/api/") || path.startsWith("//"))
    throw new Error("Invalid sign-in request.");
  let response: Response;
  try {
    response = await fetch(path, {
      ...options,
      credentials: "same-origin",
      cache: "no-store",
      redirect: "error",
      signal: options.signal ?? AbortSignal.timeout(30000),
    });
  } catch (error) {
    if (
      error instanceof Error &&
      ["TimeoutError", "AbortError"].includes(error.name)
    )
      throw new Error(
        "Sign-in confirmation timed out. Refresh this page to check your session before trying again.",
      );
    throw new Error(
      "Unable to connect to sign-in. Check your connection, then refresh this page before trying again.",
    );
  }
  if (
    !response.headers
      .get("content-type")
      ?.toLowerCase()
      .includes("application/json")
  )
    throw new Error(
      "The sign-in service returned an unexpected response. Refresh this page and try again.",
    );
  return response;
}
export function authRequestMessage(
  error: unknown,
  fallback = "Unable to sign in. Please try again.",
) {
  return error instanceof Error ? error.message : fallback;
}
