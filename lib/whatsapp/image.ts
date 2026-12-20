import "server-only";
import sharp from "sharp";

// Re-encode private uploads before sending. Discard EXIF (including GPS),
// reject mismatched and animated files, and bound decoded image size.
export async function preparePhoto(file: File) {
  try {
    const photo = sharp(Buffer.from(await file.arrayBuffer()), {
      limitInputPixels: 25000000,
      failOn: "warning",
    });
    const info = await photo.metadata();
    if (
      !["jpeg", "png"].includes(info.format) ||
      file.type !== "image/" + info.format ||
      (info.pages ?? 1) > 1
    )
      return null;
    const bytes = await photo
      .rotate()
      .resize({
        width: 2048,
        height: 2048,
        fit: "inside",
        withoutEnlargement: true,
      })
      .flatten({ background: "white" })
      .jpeg({ quality: 88 })
      .toBuffer();
    if (bytes.length > 5_000_000) return null;
    return new Blob([new Uint8Array(bytes)], { type: "image/jpeg" });
  } catch {
    return null;
  }
}
