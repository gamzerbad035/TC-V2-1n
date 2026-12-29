// One record per physical line keeps correction reports aligned with spreadsheets.
export const columns = [
  "legacy_id",
  "member_id",
  "first_name",
  "last_name",
  "email",
  "phone",
  "savings_ngn",
  "contributions_ngn",
  "outstanding_loan_ngn",
] as const;
// Retain the internal nine-cell layout for old files, history and the RPC.
export const templateColumns = columns.slice(2);
export const maxRows = 250;
export const maxBytes = 512 * 1024;
export type ImportRow = {
  line: number;
  cells: string[];
  error: string;
  action?: "new" | "match";
  memberId?: string;
};
export type ImportBatch = {
  id: string;
  as_of: string;
  created_at: string;
  created_count: number;
  matched_count: number;
  skipped_count: number;
};
export function nigeriaToday() {
  return new Date(Date.now() + 3600000).toISOString().slice(0, 10);
}
export class ImportError extends Error {}
export function validAsOf(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    value >= "1800-01-01" &&
    value <= nigeriaToday() &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value
  );
}
function fields(line: string) {
  const values: string[] = [];
  let value = "",
    quoted = false,
    closed = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch !== '"') value += ch;
      else if (line[i + 1] === '"') {
        value += '"';
        i++;
      } else {
        quoted = false;
        closed = true;
      }
    } else if (ch === ",") {
      values.push(value.trim());
      value = "";
      closed = false;
      if (values.length > columns.length) return null;
    } else if (ch === '"' && !value && !closed) quoted = true;
    else if (closed || ch === '"') return null;
    else value += ch;
  }
  if (quoted) return null;
  return [...values, value.trim()];
}
export function parseImport(csv: string): ImportRow[] {
  if (!csv || new TextEncoder().encode(csv).length > maxBytes)
    throw new ImportError("Choose a non-empty CSV file up to 512 KB.");
  if (/[\u0000\ufffd]/.test(csv))
    throw new ImportError("Save your spreadsheet as CSV UTF-8 and try again.");
  const lines = csv.replace(/^\uFEFF/, "").split(/\r\n?|\n/);
  const header = fields(lines[0]);
  if (
    !header ||
    new Set(header).size !== header.length ||
    header.some((name) => !(columns as readonly string[]).includes(name)) ||
    columns.slice(2, 6).some((name) => !header.includes(name))
  )
    throw new ImportError(
      "Use first_name, last_name, email and phone. Remove duplicate or unknown headings, or download the template.",
    );
  const rows: ImportRow[] = [];
  const seen = new Map<string, ImportRow>();
  for (let i = 1; i < lines.length; i++) {
    if (!lines[i].trim()) continue;
    const source = fields(lines[i]);
    const cells = source && source.length === header.length
      ? columns.map(name => source[header.indexOf(name)] ?? "")
      : null;
    if (cells?.every((v) => !v)) continue;
    if (rows.length >= maxRows)
      throw new ImportError(
        "Split your file into batches of up to 250 members.",
      );
    const row: ImportRow = { line: i + 1, cells: cells || source || [], error: "" };
    rows.push(row);
    if (!cells || cells.length !== columns.length) {
      row.error =
        "Expected " + header.length + " columns. Check commas, quotation marks and line breaks.";
      continue;
    }
    const errors: string[] = [];
    cells[1] = cells[1].toUpperCase();
    cells[4] = cells[4].toLowerCase();
    const [legacy, member, first, last, email, phone] = cells;
    if (legacy && !/^[a-z0-9][a-z0-9._/-]{0,59}$/i.test(legacy))
      errors.push("Enter a valid legacy ID");
    if (member && !/^[A-Z0-9][A-Z0-9_-]{1,49}$/.test(member))
      errors.push("Check the CoovantaOS Member ID");
    if (
      [first, last].some(
        (v) =>
          !v ||
          v.length > 80 ||
          !/[\p{L}]/u.test(v) ||
          /^[=+@-]|[\x00-\x1f]/.test(v),
      )
    )
      errors.push("Enter first and last names, up to 80 characters each");
    if (
      email.length > 254 ||
      !/^[^\s@=+\-][^\s@]*@[^\s@]+\.[^\s@]+$/.test(email)
    )
      errors.push("Check the email address");
    const digits = phone.replace(/\D/g, "");
    if (
      !/^\+?[0-9 ()-]{10,30}$/.test(phone) ||
      digits.length < 10 ||
      digits.length > 15
    )
      errors.push("Use a phone number with 10–15 digits");
    cells.slice(6).forEach((v, k) => {
      if (v && !/^\d{1,11}(?:\.\d{1,2})?$/.test(v))
        errors.push(
          "Check " +
            columns[k + 6] +
            " (positive NGN or zero, up to 2 decimals)",
        );
    });
    for (const [label, key] of [
      ["Legacy ID", legacy.toUpperCase()],
      ["Member ID", member],
      ["Email", email],
      ["Phone", digits.replace(/^234(?=\d{10}$)/, "0")],
    ]) {
      if (!key) continue;
      const id = label + ":" + key;
      const other = seen.get(id);
      if (other) {
        errors.push(label + " repeated on row " + other.line);
        if (!other.error.includes(label + " repeated"))
          other.error +=
            (other.error ? "; " : "") + label + " repeated on row " + row.line;
      } else seen.set(id, row);
    }
    row.error = errors.join("; ");
  }
  if (!rows.length)
    throw new ImportError(
      "The file contains headings only. Add at least one member.",
    );
  return rows;
}
export function csvText(rows: string[][]) {
  return (
    "\uFEFF" +
    rows
      .map((row) =>
        row
          .map((value) => {
            // Keep untrusted cells inert when someone opens an error report in Excel.
            const safe =
              /^[\s\uFEFF]*[=+@-]/.test(value) && !/^\+\d{10,15}$/.test(value)
                ? "'" + value
                : value;
            return '"' + safe.replaceAll('"', '""') + '"';
          })
          .join(","),
      )
      .join("\r\n") +
    "\r\n"
  );
}
