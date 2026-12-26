import "server-only";
import { createHash } from "node:crypto";
import type { createAdminClient } from "@/lib/supabase/admin";
import {
  CAC_MIMES,
  MAX_CAC_BYTES,
  cacFilesError,
  type EvidenceType,
  type CacFiles,
} from "./cac-registration";

type Database = ReturnType<typeof createAdminClient>;
export const CAC_BUCKET = "cooperative-registration-documents";

export const SOCIETY_BUCKET = "coovanta-society-evidence";
export type EvidenceSummary = {
  cvn: string;
  position: string;
  emailVerified: true;
  phoneVerified?: true;
  identity: "manual";
};
export async function evidenceSummary(db: Database, id: string) {
  const { data, error } = await db.storage
    .from(SOCIETY_BUCKET)
    .download(id + "/application.json");
  if (error || !data || data.size > 4096) return null;
  const row = JSON.parse(await data.text());
  return typeof row.cvn === "string" &&
    typeof row.position === "string" &&
    row.emailVerified === true &&
    row.identity === "manual"
    ? ({
        position: row.position as string,
        cvn: row.cvn as string,
        emailVerified: true,
        ...(row.phoneVerified===true?{phoneVerified:true as const}:{}),
        identity: "manual",
      } as const)
    : null;
}
async function matchesFileType(file: File) {
  const start = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  const ends = new Uint8Array(await file.slice(-1024).arrayBuffer());
  if (file.type === "application/pdf")
    return (
      new TextDecoder().decode(start).startsWith("%PDF-") &&
      /%%EOF\s*$/.test(new TextDecoder().decode(ends))
    );
  if (file.type === "image/jpeg")
    return (
      start[0] === 255 &&
      start[1] === 216 &&
      start[2] === 255 &&
      ends.at(-2) === 255 &&
      ends.at(-1) === 217
    );
  return (
    file.type === "image/png" &&
    [137, 80, 78, 71, 13, 10, 26, 10].every((v, i) => start[i] === v) &&
    [73, 69, 78, 68, 174, 66, 96, 130].every((v, i) => ends.at(i - 8) === v)
  );
}

export async function readDocuments(type: EvidenceType, form: FormData | null) {
  const files: CacFiles = {};
  const kinds: string[] = type.documents.map((d) => d.kind);
  if (form) {
    for (const [key] of form.entries()) {
      if (key !== "payload" && !kinds.includes(key))
        return {
          error: "Attach only the requested registration documents.",
        } as const;
    }
    for (const { kind } of type.documents) {
      const values = form.getAll(kind);
      if (values.length !== 1 || typeof values[0] === "string") continue;
      files[kind] = values[0];
    }
  }
  const error = cacFilesError(type, files);
  if (error) return { error } as const;
  const hashes = new Set<string>();
  for (const { kind, label } of type.documents) {
    const file = files[kind]!;
    if (!(await matchesFileType(file)))
      return {
        error: `Choose a valid PDF, JPG or PNG for the ${label}.`,
      } as const;
    const hash = createHash("sha256")
      .update(new Uint8Array(await file.arrayBuffer()))
      .digest("hex");
    if (hashes.has(hash))
      return {
        error:
          "Choose a different file for each required registration document.",
      } as const;
    hashes.add(hash);
  }
  return { files } as const;
}

// Use only server-generated IDs and fixed document keys. Never store applicant filenames.
export function stageDocuments(
  db: Database,
  type: EvidenceType,
  files: CacFiles,
  summary: EvidenceSummary,
) {
  const id = crypto.randomUUID();
  const paths: string[] = [];
  return {
    id,
    async upload() {
      const storage = db.storage;
      let bucket = await storage.getBucket(SOCIETY_BUCKET);
      if (bucket.error) {
        // A concurrent first registration may already have created the bucket.
        await storage.createBucket(SOCIETY_BUCKET, {
          public: false,
          fileSizeLimit: MAX_CAC_BYTES,
          allowedMimeTypes: [...CAC_MIMES, "application/json"],
        });
        bucket = await storage.getBucket(SOCIETY_BUCKET);
      }
      if (bucket.error || bucket.data?.public !== false)
        throw Error("Private storage unavailable");
      for (const { kind } of type.documents) {
        const file = files[kind]!;
        const path = `${id}/${kind}`;
        paths.push(path);
        const result = await storage
          .from(SOCIETY_BUCKET)
          .upload(path, await file.arrayBuffer(), {
            contentType: file.type,
            upsert: false,
            cacheControl: "0",
          });
        if (result.error) throw Error("Storage write failed");
      }
      const path = id + "/application.json";
      paths.push(path);
      const saved = await storage
        .from(SOCIETY_BUCKET)
        .upload(path, new TextEncoder().encode(JSON.stringify(summary)), {
          contentType: "application/json",
          upsert: false,
          cacheControl: "0",
        });
      if (saved.error) throw Error("Cannot store review information");
    },
    discard: () => removeDocuments(db, paths),
  };
}

export async function removeDocuments(db: Database, paths: string[]) {
  if (!paths.length) return true;
  try {
    const { error } = await db.storage.from(SOCIETY_BUCKET).remove(paths);
    if (!error) return true;
  } catch {}
  console.error(
    "Private registration document cleanup needed",
    paths[0].split("/")[0],
  );
  return false;
}
