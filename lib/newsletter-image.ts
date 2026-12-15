export const mediaBucket = "newsletter-images";
export const isNewsletterImage = (name: unknown): name is string =>
  typeof name === "string" &&
  /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}\.jpg$/.test(name);
export function newsletterImage(name?: string) {
  return isNewsletterImage(name)
    ? process.env.NEXT_PUBLIC_SUPABASE_URL +
        "/storage/v1/object/public/" +
        mediaBucket +
        "/" +
        name
    : "";
}
