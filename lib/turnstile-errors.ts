export function turnstileFailure(code: unknown) {
  const value = String(code || "");
  if (
    ["110100", "110110", "110200", "400020", "400021", "400070"].includes(value)
  )
    return {
      message:
        "Security verification is unavailable for this website. Please contact support.",
      retryable: false,
    };
  if (value === "200100")
    return {
      message:
        "The security check could not validate this page. Check your device date and time, then refresh the page. Support code: 200100.",
      retryable: false,
    };
  if (value === "110620" || value === "110600")
    return {
      message: "The security check timed out. Please try again.",
      retryable: true,
    };
  if (/^(300|600)/.test(value))
    return {
      message:
        "Security verification was unsuccessful. Please retry. If it continues, contact support with code " +
        value +
        ".",
      retryable: true,
    };
  if (value === "200500")
    return {
      message:
        "The security check could not load. Allow challenges.cloudflare.com in your browser or network, then retry.",
      retryable: true,
    };
  return {
    message:
      "Security verification could not finish. Please retry." +
      (/^\d{3,6}$/.test(value) ? " Support code: " + value + "." : ""),
    retryable: true,
  };
}
