import sharp from "sharp";
import { staffOwner } from "@/lib/staff-owner";
import { getMemberSession } from "@/lib/member-auth";
import { createAdminClient } from "@/lib/supabase/server";
import { allowAuthRequest } from "@/lib/auth-actions";

const fail = (error: string, status: number) =>
  Response.json({ error }, { status });
export async function POST(request: Request) {
  const owner = await staffOwner();
  if (!owner) return fail("Sign in as the cooperative owner.", 403);
  if (!(await allowAuthRequest("product-photos:" + owner.organizationId, 60)))
    return fail("Too many uploads. Try again later.", 429);
  let encoded: string;
  try {
    const file = (await request.formData()).get("file");
    if (!(file instanceof File) || !file.size || file.size > 5 * 1024 * 1024)
      return fail("Choose an image up to 5 MB.", 400);
    const image = sharp(Buffer.from(await file.arrayBuffer()), {
      limitInputPixels: 40000000,
      failOn: "error",
    });
    const meta = await image.metadata();
    if (
      !["webp", "jpeg", "png"].includes(meta.format) ||
      Number(meta.pages) > 1
    )
      return fail("Choose a still JPEG, PNG or WebP image.", 400);
    const result = await image
      .rotate()
      .resize({
        width: 1280,
        height: 960,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 81 })
      .toBuffer();
    encoded = result.toString("base64");
    if (encoded.length > 524288)
      encoded = (
        await sharp(result)
          .resize({ width: 900, height: 700, fit: "inside" })
          .webp({ quality: 68 })
          .toBuffer()
      ).toString("base64");
    if (encoded.length > 524288)
      return fail("Use a smaller or less detailed photo.", 400);
  } catch {
    return fail("Cannot read this image. Use a JPEG, PNG or WebP file.", 400);
  }
  const { data, error } = await createAdminClient()
    .from("product_photos")
    .insert({ organization_id: owner.organizationId, webp: encoded })
    .select("id")
    .single();
  if (error || !data)
    return fail("Photo storage is unavailable. Please retry.", 503);
  return Response.json({ url: "/api/upload?photo=" + data.id });
}

export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("photo");
  if (!id || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id))
    return fail("Photo not found.", 404);
  const member = await getMemberSession();
  const org = member?.organizationId || (await staffOwner())?.organizationId;
  if (!org) return fail("Sign in to view product photos.", 403);
  const { data, error } = await createAdminClient()
    .from("product_photos")
    .select("webp")
    .eq("organization_id", org)
    .eq("id", id)
    .maybeSingle();
  if (error || !data) return fail("Photo not found.", 404);
  return new Response(new Uint8Array(Buffer.from(data.webp, "base64")), {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Cross-Origin-Resource-Policy": "same-origin",
    },
  });
}
