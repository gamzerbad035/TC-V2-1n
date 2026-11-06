export function turnstileFailure(code: unknown) {
  const value = String(code || "");
  if (["110100", "110110", "110200", "400020", "400021"].includes(value))
    return {
      message:
        "Security verification is unavailable for this website. Please contact support.",
      retryable: false,
    };
  if (value === "110620" || value === "110600")
    return {
      message: "The security check timed out. Please try again.",
      retryable: true,
    };
  return {
    message:
      "The security check could not connect. Check your connection or content blocker, then retry.",
    retryable: true,
  };
}
