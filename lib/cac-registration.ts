export const CAC_AUTHORITY = "Corporate Affairs Commission";
export const CAC_SEARCH = "https://icrp.cac.gov.ng/public-search/";
export const MAX_CAC_BYTES = 4_000_000;
export const CAC_MIMES = ["application/pdf", "image/png", "image/jpeg"];
export const CAC_LIMIT_MESSAGE = "CAC documents must total 4 MB or less.";

export const cacTypes = {
  cac_bn: {
    label: "CAC · Business Name (BN)",
    prefix: "BN",
    documents: [
      { kind: "certificate", label: "CAC Certificate of Registration" },
    ],
  },
  cac_ltd: {
    label: "CAC · Limited Company (LTD)",
    prefix: "RC",
    documents: [
      { kind: "certificate", label: "CAC Certificate of Incorporation" },
      { kind: "statusReport", label: "CAC Status Report" },
      {
        kind: "memart",
        label: "Memorandum & Articles of Association (MEMART)",
      },
    ],
  },
} as const;

export type CacType = (typeof cacTypes)[keyof typeof cacTypes];
export type DocumentKind = CacType["documents"][number]["kind"];
export type CacFiles = Partial<Record<DocumentKind, File>>;

export function cacType(value: unknown) {
  return value === "cac_bn" || value === "cac_ltd" ? cacTypes[value] : null;
}

export function namesCacAuthority(value: unknown) {
  return (
    typeof value === "string" &&
    /^(cac|corporate affairs commission( *\(cac\))?)$/i.test(value.trim())
  );
}

// Format only. Registration status and legal name must be checked by a human.
export function cacNumber(type: CacType, input: unknown) {
  if (typeof input !== "string") return null;
  const match = /^(?:(BN|RC)[ .-]?)?(\d{1,12})$/.exec(
    input.trim().toUpperCase(),
  );
  if (
    !match ||
    (match[1] && match[1] !== type.prefix) ||
    !/[1-9]/.test(match[2])
  )
    return null;
  return type.prefix + match[2];
}

export function cacFilesError(
  type: CacType,
  files: CacFiles,
  requireAll = true,
) {
  let total = 0;
  for (const { kind, label } of type.documents) {
    const file = files[kind];
    if (!file) {
      if (requireAll) return `Attach the ${label} to continue.`;
      continue;
    }
    if (!file.size || !CAC_MIMES.includes(file.type))
      return `Choose a non-empty PDF, JPG or PNG for the ${label}.`;
    total += file.size;
  }
  return total > MAX_CAC_BYTES ? CAC_LIMIT_MESSAGE : null;
}
