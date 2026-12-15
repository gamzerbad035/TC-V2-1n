import sharp from "sharp";
import { randomUUID } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/server";
import { platformActor, recordAdminEvent } from "@/lib/console/server";
import { mediaBucket } from "@/lib/newsletter-image";
const fail = (error: string, status = 400) =>
  Response.json({ error }, { status });
const max = 3 * 1024 * 1024;
export async function POST(req: Request) {
  try {
    const actor = await platformActor();
    if (!actor) return fail("Access denied.", 403);
    if (
      !["image/jpeg", "image/png", "image/webp"].includes(
        req.headers.get("content-type") || "",
      ) ||
      Number(req.headers.get("content-length")) > max
    )
      return fail("Upload a JPG, PNG or WebP up to 3 MB.");
    const raw = Buffer.from(await req.arrayBuffer());
    if (!raw.length || raw.length > max)
      return fail("Upload an image up to 3 MB.");
    let image: Buffer;
    try {
      const pipeline = sharp(raw, {
        limitInputPixels: 24000000,
        failOn: "warning",
      });
      const metadata = await pipeline.metadata();
      if (
        !["jpeg", "png", "webp"].includes(metadata.format || "") ||
        (metadata.pages || 1) > 1
      )
        throw Error();
      image = await pipeline
        .rotate()
        .resize({
          width: 1200,
          height: 1800,
          fit: "inside",
          withoutEnlargement: true,
        })
        .flatten({ background: "#ffffff" })
        .jpeg({ quality: 84, mozjpeg: true })
        .toBuffer();
    } catch {
      return fail("Choose a valid still JPG, PNG or WebP under 24 megapixels.");
    }
    const storage = createAdminClient().storage;
    const bucket = await storage.getBucket(mediaBucket);
    if (!bucket.data) {
      const created = await storage.createBucket(mediaBucket, {
        public: true,
        allowedMimeTypes: ["image/jpeg"],
        fileSizeLimit: 4194304,
      });
      if (created.error && !(await storage.getBucket(mediaBucket)).data?.public)
        throw created.error;
    } else if (!bucket.data.public) throw Error();
    const name = randomUUID() + ".jpg";
    const { error } = await storage
      .from(mediaBucket)
      .upload(name, image, {
        contentType: "image/jpeg",
        cacheControl: "31536000",
        upsert: false,
      });
    if (error) throw error;
    await recordAdminEvent(req, actor, "marketing.image", "success", { name });
    return Response.json({ name });
  } catch {
    return fail("Unable to upload this image. Please try again.", 503);
  }
}
