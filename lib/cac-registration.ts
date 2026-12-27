export const CAC_AUTHORITY = "Corporate Affairs Commission";
export const CAC_SEARCH = "https://icrp.cac.gov.ng/public-search/";
export const MAX_CAC_BYTES = 4_000_000;
export const CAC_MIMES = ["application/pdf", "image/png", "image/jpeg"];
export const CAC_LIMIT_MESSAGE =
  "Registration documents must total 4 MB or less.";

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

const societyDocuments = [
  {
    kind: "certificate",
    label: "Cooperative registration certificate",
    hint: "Include the registration number, issue date and issuing authority.",
  },
  {
    kind: "bylaws",
    label: "Registered bye-laws",
    hint: "Include all approved pages in one PDF if there are multiple pages.",
  },
  {
    kind: "resolution",
    label: "Signed committee resolution",
    hint: "Name the administrator and authorise them to manage this cooperative on CoovantaOS.",
  },
] as const;
export const societyTypes = {
  coop_state: {
    label: "State or FCT cooperative registration",
    documents: societyDocuments,
  },
  coop_federal: {
    label: "Federal cooperative registration",
    documents: societyDocuments,
  },
  coop_ncsr: {
    label: "National Cooperative Smart Registry (NCSR)",
    documents: societyDocuments,
  },
  coop_union: {
    label: "Registered cooperative union or federation",
    documents: societyDocuments,
  },
} as const;
export function societyType(value: unknown) {
  return typeof value === "string" && Object.hasOwn(societyTypes, value)
    ? societyTypes[value as keyof typeof societyTypes]
    : null;
}
export const nationalRegistry = "National Cooperative Smart Registry";
export function societyError(input: {
  registrationType?: unknown;
  registrationNumber?: unknown;
  issuingAuthority?: unknown;
  cvn?: unknown;
}) {
  const {
    registrationType: t,
    registrationNumber: n,
    issuingAuthority: a,
    cvn: c,
  } = input;
  if (!societyType(t)) return "Choose a cooperative registration type.";
  if (
    typeof n !== "string" ||
    !n.trim() ||
    n.length > 100 ||
    !/[a-z0-9]/i.test(n) ||
    /^(BN|RC)[ .\/-]*\d+$/i.test(n.trim())
  )
    return "Enter the cooperative registration number printed on your certificate.";
  if (
    typeof a !== "string" ||
    !a.trim() ||
    /\b(?:C\.?\s*A\.?\s*C|corporate affairs commission)\b/i.test(a)
  )
    return "Enter the cooperative authority that issued your certificate.";
  if (t === "coop_ncsr" && a !== nationalRegistry)
    return "Use the National Cooperative Smart Registry as issuer.";
  if (
    c !== undefined &&
    (typeof c !== "string" ||
      (c.trim() && !/^[a-z0-9][a-z0-9 ._\/-]{0,79}$/i.test(c.trim())))
  )
    return "Copy your cooperative verification number exactly as issued.";
  return null;
}
export type EvidenceType =
  CacType | NonNullable<ReturnType<typeof societyType>>;
export type DocumentKind = EvidenceType["documents"][number]["kind"];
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
  const match = /^(?:(BN|RC)[ .-]?)?(\d{6,7})$/.exec(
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
  type: EvidenceType,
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

export const evidenceChecks = {
  registry:
    "I checked the certificate, name and number with the issuing authority.",
  bylaws: "I reviewed the registered bye-laws and the signed resolution.",
  identity:
    "I independently confirmed the administrator’s identity, phone number and authority.",
} as const;
export function pendingSocietyReview(o: {
  registration_type?: string | null;
  status?: string;
  approved_by?: string | null;
}) {
  return (
    !!societyType(o.registration_type) &&
    o.status === "active" &&
    o.approved_by === "system_auto_trial"
  );
}
export function financeHold(o: {
  registration_type?: string | null;
  status?: string;
  approved_by?: string | null;
}) {
  return (
    !!societyType(o.registration_type) &&
    (!["active", "approved"].includes(o.status || "") ||
      !o.approved_by ||
      o.approved_by === "system_auto_trial")
  );
}
