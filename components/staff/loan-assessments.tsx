"use client";
import { useState } from "react";
import useSWR from "swr";
export function LoanAssessments({
  loanId,
  owner = false,
}: {
  loanId: string;
  owner?: boolean;
}) {
  const { data, error, mutate } = useSWR(
    owner
      ? `/api/cooperative/loans/${loanId}/assessments`
      : `/api/staff/recommendations?loanId=${loanId}`,
    async (url: string) => {
      const r = await fetch(url, { cache: "no-store" });
      const d = await r.json();
      if (!r.ok) throw Error(d.error);
      return d;
    },
  );
  return (
    <section className="rounded-xl border bg-slate-50 p-4">
      <h3 className="text-sm font-semibold">
        {owner ? "Staff assessments" : "Your assessment history"}
      </h3>
      {error ? (
        <p role="alert" className="mt-3 text-sm text-amber-800">
          Assessments could not be loaded.{" "}
          <button className="underline" onClick={() => void mutate()}>
            Retry
          </button>
        </p>
      ) : !data ? (
        <p className="mt-2 text-xs text-slate-500">Loading assessments…</p>
      ) : data.assessments.length === 0 ? (
        <p className="mt-2 text-xs text-slate-500">
          No assessments have been submitted.
        </p>
      ) : (
        <div className="mt-3 max-h-64 space-y-3 overflow-y-auto">
          {data.assessments.map((x: any) => (
            <article key={x.id} className="rounded-lg border bg-white p-3">
              <p className="text-xs font-semibold">
                {x.staff_name} ·{" "}
                {x.kind === "decision" ? "Decision: " : "Assessment: "}
                {x.recommendation?.replaceAll("_", " ")}
              </p>
              <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">
                {x.notes}
              </p>
              <p className="mt-2 text-[10px] text-slate-400">
                {new Date(x.created_at).toLocaleString("en-NG", {
                  timeZone: "Africa/Lagos",
                })}
              </p>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

export function LoanAssessmentHistory({
  loanId,
  owner = false,
}: {
  loanId: string;
  owner?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <details
      className="mt-3 min-w-[220px]"
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary className="cursor-pointer text-xs text-teal-800">
        Assessment history
      </summary>
      {open && <LoanAssessments loanId={loanId} owner={owner} />}
    </details>
  );
}
