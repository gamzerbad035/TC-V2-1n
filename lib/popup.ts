import { isNewsletterImage } from "./newsletter-image";
export type PopupOptions = {
  image?: string;
  alt?: string;
  highlights?: string[];
  placement?: "home" | "contact" | "both";
  frequency?: "once" | "session" | "daily" | "page";
  delay?: number;
  duration?: number;
};

export function popupOptions(config: PopupOptions): PopupOptions {
  const {
    image,
    alt,
    highlights = [],
    placement = "home",
    frequency = "once",
    delay = 0,
    duration = 0,
  } = config;
  if (
    image &&
    (!isNewsletterImage(image) ||
      typeof alt !== "string" ||
      !alt.trim() ||
      alt.trim().length > 180)
  )
    throw Error(
      "Upload a valid image and add a description of up to 180 characters.",
    );
  if (
    !Array.isArray(highlights) ||
    highlights.length > 3 ||
    highlights.some(
      (x) => typeof x !== "string" || x.trim().length > 80 || /[\r\n]/.test(x),
    )
  )
    throw Error("Use up to three highlights of 80 characters each.");
  if (
    !["home", "contact", "both"].includes(placement) ||
    !["once", "session", "daily", "page"].includes(frequency)
  )
    throw Error("Choose where and how often to display this popup.");
  if (
    !Number.isInteger(delay) ||
    delay < 0 ||
    delay > 120 ||
    !Number.isInteger(duration) ||
    (duration !== 0 && (duration < 5 || duration > 300))
  )
    throw Error(
      "Choose a delay of 0–120 seconds. Auto-close can be off or 5–300 seconds.",
    );
  return {
    placement,
    frequency,
    delay,
    duration,
    highlights: highlights.map((x) => x.trim()).filter(Boolean),
    ...(image ? { image, alt: alt!.trim() } : {}),
  };
}
export function eligiblePopup(
  options: PopupOptions,
  page: "home" | "contact" | "dashboard",
  last: string | null,
  now: number,
) {
  const placement = options.placement ?? "home";
  if (page !== "dashboard" && placement !== "both" && placement !== page)
    return false;
  if (!last || options.frequency === "page") return true;
  return options.frequency === "daily" && now - Number(last) >= 86400000;
}
