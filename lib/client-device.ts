// User-agent information describes what the browser reports, not verified hardware.
export function clientDevice(userAgent?: string | null) {
  const ua = (userAgent || "").slice(0, 512);
  if (!ua)
    return {
      browser: "Unknown browser",
      os: "Unknown OS",
      device: "Unknown device",
    };
  const browser = /Edg(?:A|iOS)?\//.test(ua)
    ? "Edge"
    : /(?:OPR|Opera)\//.test(ua)
      ? "Opera"
      : /(?:Firefox|FxiOS)\//.test(ua)
        ? "Firefox"
        : /(?:Chrome|CriOS)\//.test(ua)
          ? "Chrome"
          : /Version\/.+Safari\//.test(ua)
            ? "Safari"
            : "Unknown browser";
  const os = /iPhone|iPad|iPod/.test(ua)
    ? "iOS / iPadOS"
    : /Android/.test(ua)
      ? "Android"
      : /Windows NT/.test(ua)
        ? "Windows"
        : /Macintosh|Mac OS X/.test(ua)
          ? "macOS"
          : /Linux|X11/.test(ua)
            ? "Linux"
            : "Unknown OS";
  const device = /iPad|Tablet|Android(?!.*Mobile)/.test(ua)
    ? "Tablet"
    : /Mobile|iPhone|iPod/.test(ua)
      ? "Mobile"
      : /Windows NT|Macintosh|X11|Linux/.test(ua)
        ? "Desktop"
        : "Unknown device";
  return { browser, os, device };
}
