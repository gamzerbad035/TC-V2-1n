"use client";
import { FileCheck2, Upload, X } from "lucide-react";
import {
  CAC_MIMES,
  cacFilesError,
  type EvidenceType,
  type CacFiles,
} from "@/lib/cac-registration";

export function CacDocuments({
  type,
  number,
  files,
  onChange,
}: {
  type: EvidenceType;
  number: string;
  files: CacFiles;
  onChange: (files: CacFiles) => void;
}) {
  const issue = cacFilesError(type, files, false);
  const total = type.documents.reduce(
    (n, d) => n + (files[d.kind]?.size ?? 0),
    0,
  );
  return (
    <fieldset className="min-w-0 space-y-3 rounded-xl border bg-slate-50 p-3 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="font-semibold">Cooperative documents</h4>
        <span className="break-all rounded-md bg-primary/10 px-2 py-1 text-xs font-medium text-primary">
          {number}
        </span>
      </div>
      <p id="doc-guidance" className="text-sm text-muted-foreground">
        Upload clear copies in PDF, JPG or PNG format. Your files are stored
        privately after email verification. The combined limit is 4 MB.
      </p>
      {type.documents.map(({ kind, label }) => {
        const file = files[kind];
        const d = type.documents.find((x) => x.kind === kind);
        return (
          <div
            key={kind}
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3"
          >
            <div className="min-w-0 flex-1 basis-48">
              <label htmlFor={kind} className="text-sm font-medium">
                {label} <span className="text-destructive">*</span>
              </label>
              {d && "hint" in d && (
                <p className="mt-1 text-xs leading-5 text-slate-600">
                  {d.hint}
                </p>
              )}
              {file && (
                <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                  <FileCheck2 aria-hidden className="size-4 shrink-0" />
                  <span className="truncate">{file.name}</span>
                </p>
              )}
            </div>
            <div className="flex items-center gap-2">
              <label className="relative inline-flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm font-medium text-primary hover:bg-muted focus-within:ring-2">
                <Upload className="size-4" aria-hidden />
                {file ? "Replace" : "Choose file"}
                <input
                  className="absolute inset-0 w-full cursor-pointer opacity-0"
                  id={kind}
                  type="file"
                  aria-label={label}
                  aria-describedby="doc-guidance"
                  aria-required="true"
                  accept={CAC_MIMES.join(",")}
                  onChange={(event) => {
                    const selected = event.target.files?.[0];
                    if (selected) onChange({ ...files, [kind]: selected });
                    event.target.value = "";
                  }}
                />
              </label>
              {file && (
                <button
                  type="button"
                  aria-label={`Remove ${label}`}
                  className="rounded-md p-2 hover:bg-muted"
                  onClick={() => onChange({ ...files, [kind]: undefined })}
                >
                  <X className="size-4" />
                </button>
              )}
            </div>
          </div>
        );
      })}
      <p
        aria-live="polite"
        className={
          issue ? "text-sm text-destructive" : "text-xs text-muted-foreground"
        }
      >
        {issue ||
          `${type.documents.filter((d) => files[d.kind]).length} of ${type.documents.length} attached · ${(total / 1_000_000).toFixed(2)} MB of 4 MB`}
      </p>
    </fieldset>
  );
}
