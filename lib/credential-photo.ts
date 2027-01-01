import sharp from "sharp";
export async function photo(
  input: FormDataEntryValue | null,
  portrait = false,
) {
  if (!input || typeof input === "string" || input.size > 2_000_000)
    throw Error();
  const image = sharp(Buffer.from(await input.arrayBuffer()), {
    limitInputPixels: 25_000_000,
    failOn: "warning",
  });
  const meta = await image.metadata();
  if (
    !["jpeg", "png", "webp"].includes(meta.format || "") ||
    (meta.pages || 1) > 1 ||
    Math.min(meta.width || 0, meta.height || 0) < 240
  )
    throw Error();
  // Re-encode on the server to strip metadata (including GPS) and non-image data.
  const output = await image
    .rotate()
    .resize(portrait ? 480 : 1500, portrait ? 480 : 1500, {
      fit: "inside",
      withoutEnlargement: true,
    })
    .jpeg({ quality: 85 })
    .toBuffer();
  if (output.length > (portrait ? 350_000 : 1_100_000)) throw Error();
  return output.toString("base64");
}
