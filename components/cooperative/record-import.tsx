"use client";
import { useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  History,
  Loader2,
  ShieldCheck,
  UploadCloud,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  columns,
  templateColumns,
  csvText,
  maxBytes,
  nigeriaToday,
  type ImportBatch,
  type ImportRow,
} from "@/lib/member-import";

const endpoint = "/api/cooperative/record-imports";
const panel =
  "min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7";
const money = new Intl.NumberFormat("en-NG", {
  style: "currency",
  currency: "NGN",
  minimumFractionDigits: 2,
});
function amount(s: string) {
  return s && /^\d{1,11}(\.\d{1,2})?$/.test(s)
    ? money.format(Number(s))
    : s || "—";
}
function download(name: string, rows: string[][]) {
  const url = URL.createObjectURL(
    new Blob([csvText(rows)], { type: "text/csv;charset=utf-8" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
async function request(url: string, init?: RequestInit) {
  const res = await fetch(url, {
    cache: "no-store",
    redirect: "error",
    ...init,
  });
  const result = await res.json();
  if (!res.ok) throw Error(result.error || "Please try again.");
  return result;
}
function message(e: unknown) {
  return e instanceof Error &&
    !(e instanceof TypeError || e instanceof SyntaxError)
    ? e.message
    : "Connection interrupted. Check import history before retrying.";
}

function Grid({
  rows,
  saved = false,
  archive = false,
}: {
  rows: ImportRow[];
  saved?: boolean;
  archive?: boolean;
}) {
  const [failedOnly, setFailed] = useState(false),
    [query, setQuery] = useState(""),
    [page, setPage] = useState(0);
  const failed = rows.filter((r) => r.error);
  const filtered = (failedOnly ? failed : rows).filter((r) =>
    [r.memberId, ...r.cells]
      .join(" ")
      .toLowerCase()
      .includes(query.toLowerCase().trim()),
  );
  return (
    <div className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Input
          aria-label="Search records"
          className="max-w-xs"
          placeholder="Search name or ID"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setPage(0);
          }}
        />
        {saved && rows.some(r => !r.error && r.memberId) && (
          <Button type="button" variant="outline" onClick={() => download("CoovantaOS-member-IDs", [
            ["source_row","member_id","full_name","result"],
            ...rows.filter(r => !r.error && r.memberId).map(r => [String(r.line),r.memberId!,r.cells.slice(2,4).join(" ").trim(),r.action === "new" ? "Created" : "Matched"])
          ])}><Download className="mr-2 size-4" />Download member IDs</Button>
        )}
        {!!failed.length && (
          <>
            <Button
              type="button"
              variant={failedOnly ? "default" : "outline"}
              aria-pressed={failedOnly}
              onClick={() => {
                setFailed(!failedOnly);
                setPage(0);
              }}
            >
              {failedOnly ? "Show all" : "Failed only"} ({failed.length})
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                download("CoovantaOS-errors", [
                  ["source_row", "reason", ...columns],
                  ...failed.map((r) => [
                    String(r.line),
                    r.error,
                    ...columns.map((_, i) => r.cells[i] || ""),
                  ]),
                ])
              }
            >
              <Download className="mr-2 size-4" />
              Error report
            </Button>
            {failed.every((r) => r.cells.length === columns.length) && (
              <Button
                type="button"
                variant="outline"
                onClick={() =>
                  download("CoovantaOS-corrections", [
                    [...columns],
                    ...failed.map((r) => r.cells),
                  ])
                }
              >
                Correction CSV
              </Button>
            )}
          </>
        )}
      </div>
      <div
        className="overflow-x-auto rounded-xl border"
        role="region"
        aria-label="Record details"
        tabIndex={0}
      >
        <table className="w-full min-w-[850px] text-left text-sm">
          <thead className="bg-slate-50 text-xs text-slate-600">
            <tr>
              {[
                "Row",
                "Member and ID",
                "Review",
                "Savings",
                "Contributions",
                "Loan outstanding",
              ].map((x, i) => (
                <th
                  key={x}
                  className={"px-3 py-3 " + (i > 2 ? "text-right" : "")}
                >
                  {x}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtered.slice(page * 10, page * 10 + 10).map((r) => (
              <tr
                key={r.line}
                className={
                  "border-t align-top " + (r.error ? "bg-rose-50/50" : "")
                }
              >
                <td className="p-3 text-slate-500">{r.line}</td>
                <td className="max-w-[230px] break-words p-3">
                  <strong className="font-medium">
                    {r.cells.slice(2, 4).join(" ").trim() || "Check source row"}
                  </strong>
                  <div className="mt-1 text-xs text-slate-500">
                    <span className="font-semibold text-blue-800">{r.memberId || r.cells[1] || (!r.error && "ID assigned on confirmation")}</span>
                    {r.cells[0] && r.cells[0] !== r.memberId && <div>Previous reference · {r.cells[0]}</div>}
                  </div>
                  {!archive && (
                    <div className="mt-1 text-xs text-slate-500">
                      {r.cells[4]} {r.cells[5]}
                    </div>
                  )}
                </td>
                <td className="max-w-[250px] p-3 text-xs leading-5">
                  {r.error ? (
                    <span className="text-rose-800">
                      <b>Failed</b>
                      <br />
                      {r.error}
                    </span>
                  ) : (
                    <span
                      className={
                        r.action === "new"
                          ? "text-blue-700"
                          : "text-emerald-700"
                      }
                    >
                      {r.action === "new"
                        ? saved
                          ? "Profile created"
                          : "New · pending approval"
                        : "Matched"}
                    </span>
                  )}
                </td>
                {[6, 7, 8].map((i) => (
                  <td
                    key={i}
                    className="max-w-[160px] break-words p-3 text-right tabular-nums"
                  >
                    {amount(r.cells[i])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {!filtered.length && (
          <p className="p-5 text-sm text-slate-500">No matching records.</p>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
        <span>{filtered.length} records · All amounts are historical</span>
        {filtered.length > 10 && (
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={!page}
              onClick={() => setPage(page - 1)}
            >
              Previous
            </Button>
            {page + 1} / {Math.ceil(filtered.length / 10)}
            <Button
              variant="outline"
              size="sm"
              disabled={(page + 1) * 10 >= filtered.length}
              onClick={() => setPage(page + 1)}
            >
              Next
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
function ImportHistory() {
  const [data, setData] = useState<{
      batches: ImportBatch[];
      more: boolean;
    } | null>(null),
    [offset, setOffset] = useState(0);
  const [open, setOpen] = useState<{
    batch: ImportBatch;
    rows: ImportRow[];
  } | null>(null);
  const [error, setError] = useState(""),
    [loading, setLoading] = useState(false);
  useEffect(() => {
    let current = true;
    setData(null);
    setError("");
    void request(endpoint + "?offset=" + offset)
      .then((x) => {
        if (current) setData(x);
      })
      .catch((e) => {
        if (current) setError(message(e));
      });
    return () => {
      current = false;
    };
  }, [offset]);
  async function view(batch: ImportBatch) {
    setError("");
    setLoading(true);
    try {
      const result = await request(endpoint + "?batch=" + batch.id);
      setOpen({ batch, rows: result.rows });
    } catch (e) {
      setError(message(e));
    } finally {
      setLoading(false);
    }
  }
  return (
    <section className={panel + " space-y-5"}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">
          {open ? "Historical records · " + open.batch.as_of : "Import history"}
        </h2>
        {open && (
          <Button variant="outline" onClick={() => setOpen(null)}>
            Back to batches
          </Button>
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm text-rose-800">
          {error}
        </p>
      )}
      {open ? (
        <Grid rows={open.rows} saved archive />
      ) : data ? (
        <div className="divide-y">
          {!data.batches.length && (
            <p className="text-sm text-slate-600">
              No imports yet. Confirm a reviewed file to save your first batch.
            </p>
          )}
          {data.batches.map((b) => (
            <div
              key={b.id}
              className="flex flex-wrap items-center justify-between gap-3 py-4"
            >
              <div>
                <p className="font-medium">Records as of {b.as_of}</p>
                <p className="text-xs text-slate-500">
                  Imported{" "}
                  {new Date(b.created_at).toLocaleString("en-NG", {
                    timeZone: "Africa/Lagos",
                  })}{" "}
                  WAT
                </p>
              </div>
              <div className="text-sm text-slate-600">
                {b.created_count} new · {b.matched_count} matched ·{" "}
                {b.skipped_count} skipped
              </div>
              <Button
                variant="outline"
                disabled={loading}
                onClick={() => view(b)}
              >
                View records
              </Button>
            </div>
          ))}
          {(offset > 0 || data.more) && (
            <div className="flex gap-2 pt-4">
              <Button
                disabled={loading || !offset}
                variant="outline"
                onClick={() => setOffset(offset - 10)}
              >
                Previous
              </Button>
              <Button
                variant="outline"
                disabled={loading || !data.more}
                onClick={() => setOffset(offset + 10)}
              >
                Next
              </Button>
            </div>
          )}
        </div>
      ) : (
        !error && <p role="status">Loading imports…</p>
      )}
    </section>
  );
}

const examples = [
  "COOP-001",
  "Leave blank for new",
  "Amina",
  "Usman",
  "amina@example.org",
  "08012345678",
  "45000.00",
  "15000.00",
  "0.00",
];
export function RecordImport() {
  const [history, setHistory] = useState(false),
    [file, setFile] = useState<File | null>(null),
    [date, setDate] = useState(""),
    [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<{
    rows: ImportRow[];
    review?: string;
    batch?: string;
    csv: string;
  } | null>(null);
  const [ack, setAck] = useState(false),
    [error, setError] = useState("");
  const rows = preview?.rows || [],
    ready = rows.filter((r) => !r.error),
    added = ready.filter((r) => r.action === "new").length;
  function clear() {
    setFile(null);
    setPreview(null);
    setAck(false);
    setError("");
  }
  async function submit(confirm = false) {
    if (busy || !file || !date || (confirm && (!preview?.review || !ack)))
      return;
    setBusy(true);
    setError("");
    try {
      if (!/\.csv$/i.test(file.name) || file.size > maxBytes)
        throw Error("Choose a CSV file up to 512 KB.");
      const csv = preview?.csv ?? (await file.text());
      const result = await request(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: confirm ? "confirm" : "preview",
          csv,
          asOf: date,
          review: preview?.review,
        }),
      });
      setPreview({ ...result, csv });
      setAck(false);
    } catch (e) {
      setError(message(e));
      setAck(false);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="min-w-0 space-y-5 pb-24">
      <div className="flex flex-wrap gap-2">
        <Button
          variant={history ? "outline" : "default"}
          disabled={busy}
          onClick={() => setHistory(false)}
        >
          <FileSpreadsheet className="mr-2 size-4" />
          Import CSV
        </Button>
        <Button
          variant={history ? "default" : "outline"}
          disabled={busy}
          onClick={() => setHistory(true)}
        >
          <History className="mr-2 size-4" />
          Import history
        </Button>
      </div>
      <div className="flex gap-3 rounded-xl border border-blue-100 bg-blue-50 p-4 text-sm leading-6 text-blue-950">
        <ShieldCheck className="mt-0.5 size-5 shrink-0 text-blue-700" />
        <div>
          <strong>Historical records only</strong>
          <p>
            These amounts stay separate from wallets, live savings,
            contributions and loan repayments. No money moves. New profiles need
            approval. Existing profiles stay unchanged.
          </p>
        </div>
      </div>
      {history ? (
        <ImportHistory />
      ) : (
        <>
          {!preview ? (
            <div className="grid min-w-0 gap-5 lg:grid-cols-2">
              <section className={panel + " space-y-5"}>
                <h2 className="text-lg font-semibold">
                  1. Prepare your records
                </h2>
                <p className="text-sm leading-6 text-slate-600">
                  Use one row per member. Keep the original headings. Save as
                  CSV UTF-8 with commas. Format phone numbers as text to
                  preserve leading zeros.
                </p>
                <Button
                  variant="outline"
                  className="text-blue-800"
                  onClick={() =>
                    download("CoovantaOS-member-template", [[...templateColumns]])
                  }
                >
                  <Download className="mr-2 size-4" />
                  Download CSV template
                </Button>
                <div className="space-y-3 text-sm leading-6 text-slate-600">
                  <p>
                    <b>New members</b> · Enter first name, last name, email and phone. No IDs are required. Each new profile gets a unique cooperative ID when you confirm the import. Download the ID list from the results or import history.
                  </p>
                  <p>
                    <b>Existing profiles</b> · To attach historical records, add a member_id column with the current ID. Name, email and phone must match. You may include a legacy_id column for previous references.
                  </p>
                  <p>
                    <b>Amounts</b> · Use naira without currency signs or commas.
                    Leave unknown amounts blank. Use 0 for a confirmed zero.
                  </p>
                </div>
                <details>
                  <summary className="cursor-pointer text-sm font-medium text-blue-700">
                    View an example row
                  </summary>
                  <dl className="mt-3 space-y-2 rounded-xl bg-slate-50 p-3 text-xs">
                    {templateColumns.map((c, i) => (
                      <div
                        key={c}
                        className="flex flex-wrap justify-between gap-1"
                      >
                        <dt className="font-mono">{c}</dt>
                        <dd>{examples[i + 2]}</dd>
                      </div>
                    ))}
                  </dl>
                </details>
              </section>
              <section className={panel + " space-y-5"}>
                <h2 className="text-lg font-semibold">2. Upload and review</h2>
                <label className="block text-sm font-medium">
                  Records as of
                  <Input
                    type="date"
                    className="mt-2 block w-full min-w-0"
                    max={nigeriaToday()}
                    min="1800-01-01"
                    disabled={busy}
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                  />
                </label>
                <p className="text-xs text-slate-500">
                  Choose the closing date for all figures in this file.
                </p>
                <label className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center hover:border-blue-500 focus-within:ring-2">
                  <UploadCloud className="size-8 text-blue-700" />
                  <span className="max-w-full break-all text-sm font-medium">
                    {file?.name || "Choose CSV file"}
                  </span>
                  <span className="text-xs text-slate-600">
                    Up to 250 rows · 512 KB
                  </span>
                  <input
                    aria-label="Choose CSV file"
                    type="file"
                    accept=".csv,text/csv"
                    disabled={busy}
                    className="sr-only"
                    onChange={(e) => {
                      setFile(e.target.files?.[0] || null);
                      setError("");
                    }}
                  />
                </label>
                <Button
                  className="w-full"
                  disabled={busy || !date || !file}
                  onClick={() => submit()}
                >
                  {busy ? (
                    <Loader2 className="mr-2 size-4 animate-spin" />
                  ) : null}
                  Preview records <ArrowRight className="ml-2 size-4" />
                </Button>
                <p className="text-xs leading-5 text-slate-500">
                  Preview checks for errors and duplicate members. It saves no
                  records and sends no invitations.
                </p>
              </section>
            </div>
          ) : (
            <section className={panel + " space-y-5"}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="flex items-center gap-2 text-lg font-semibold">
                    {preview.batch ? (
                      <>
                        <CheckCircle2 className="text-emerald-600" />
                        Import complete
                      </>
                    ) : (
                      "Review before importing"
                    )}
                  </h2>
                  <p className="break-all text-sm text-slate-500">
                    {file?.name} · As of {date}
                  </p>
                </div>
                <Button variant="outline" disabled={busy} onClick={clear}>
                  {preview.batch
                    ? "Import another file"
                    : "Change file or date"}
                </Button>
              </div>
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {[
                  [preview.batch ? "Saved" : "Ready", ready.length],
                  ["New profiles", added],
                  ["Matched", ready.length - added],
                  [
                    preview.batch ? "Skipped" : "Failed",
                    rows.length - ready.length,
                  ],
                ].map(([name, count]) => (
                  <div className="rounded-xl bg-slate-50 p-4" key={name}>
                    <p className="text-xs font-medium text-slate-600">{name}</p>
                    <p className="mt-1 text-2xl font-semibold">{count}</p>
                  </div>
                ))}
              </div>
              {rows.length !== ready.length && (
                <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
                  Failed rows are excluded. Download the error report now.
                  Correct only those rows and upload them again with the same
                  date.
                </p>
              )}
              <Grid
                key={preview.batch || "review"}
                rows={rows}
                saved={!!preview.batch}
              />
              {preview.batch ? (
                <div
                  role="status"
                  className="rounded-xl bg-emerald-50 p-4 text-sm leading-6 text-emerald-900"
                >
                  Saved to import history. No payments or invitations were sent.{" "}
                  {added > 0 &&
                    "In Members, review and approve new profiles, then use Resend setup / verification email when ready."}
                </div>
              ) : (
                !!preview.review && (
                  <div className="space-y-4 border-t pt-5">
                    <label className="flex items-start gap-3 text-sm leading-6">
                      <input
                        type="checkbox"
                        checked={ack}
                        disabled={busy}
                        onChange={(e) => setAck(e.target.checked)}
                        className="mt-1 size-4 shrink-0"
                      />
                      I reviewed the {ready.length} ready records. Save them as
                      historical figures only and create {added} pending
                      profiles.
                    </label>
                    <Button
                      disabled={!ack || busy}
                      onClick={() => submit(true)}
                    >
                      {busy
                        ? "Saving…"
                        : "Import " + ready.length + " ready records"}
                    </Button>
                  </div>
                )
              )}
            </section>
          )}
          {error && (
            <p
              role="alert"
              className="flex gap-2 rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900"
            >
              <AlertCircle className="size-5 shrink-0" />
              {error}
            </p>
          )}
        </>
      )}
    </div>
  );
}
