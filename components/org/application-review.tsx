"use client";
import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
type Application = {
  portrait: string;
  selfie?: string;
  document?: string;
  details: Record<string, string>;
  hasBvn: boolean;
  verified: boolean;
};
export function ApplicationReview({
  id,
  org,
  pending,
  onReview,
}: {
  id: string;
  org: string;
  pending: boolean;
  onReview: (ok: boolean, verified: boolean) => void;
}) {
  const [data, set] = useState<Application>(),
    [busy, wait] = useState(false),
    [error, warn] = useState(""),
    [bvn, show] = useState(""),
    [confirm, ask] = useState(false),
    [seen, mark] = useState<string[]>([]);
  useEffect(() => {
    if (!bvn) return;
    const hide = () => show("");
    const t = setTimeout(hide, 20000);
    window.addEventListener("blur", hide);
    return () => {
      clearTimeout(t);
      window.removeEventListener("blur", hide);
    };
  }, [bvn]);
  async function open(reveal = false) {
    wait(true);
    warn("");
    try {
      const r = await fetch("/api/cooperative/members/" + id + "/application", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationId: org,
          reveal,
          confirmed: confirm,
        }),
      });
      const out = await r.json();
      if (!r.ok || !out.application)
        throw Error(
          out.error ||
            "No application documents are on file for this membership.",
        );
      if (reveal) {
        show(out.application.bvn);
        ask(false);
      } else {
        set(out.application);
        onReview(false, false);
        mark([]);
      }
    } catch (e) {
      warn(e instanceof Error ? e.message : "Review unavailable.");
    } finally {
      wait(false);
    }
  }
  return (
    <section className="my-3 grid w-full min-w-0 gap-4 rounded-2xl border bg-white p-5 text-sm text-slate-700">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-blue-950">
            {pending
              ? "Application and manual identity review"
              : "Membership credentials"}
          </h2>
          <p>
            {pending
              ? "Compare all three photos, date of birth and personal information before deciding."
              : "Access is restricted to cooperative owners and recorded."}
          </p>
        </div>
        <Button
          type="button"
          disabled={busy}
          variant="outline"
          onClick={() => {
            if (data) {
              set(undefined);
              show("");
              ask(false);
              onReview(false, false);
            } else void open();
          }}
        >
          {busy ? "Checking…" : data ? "Close record" : "Open full application"}
        </Button>
      </div>
      {error && (
        <p className="text-red-700" role="alert">
          {error}
        </p>
      )}
      {data && (
        <>
          <dl className="grid gap-4 rounded-xl bg-slate-50 p-4 sm:grid-cols-2 lg:grid-cols-3">
            {Object.entries(data.details).map(([k, v]) => (
              <div key={k}>
                <dt className="text-xs text-slate-500">{k}</dt>
                <dd className="break-words font-medium">{v}</dd>
              </div>
            ))}
          </dl>
          {data.hasBvn && (
            <div className="flex flex-wrap items-center gap-3 rounded-xl border p-4">
              <strong>BVN</strong>
              {bvn ? (
                <>
                  <span className="font-mono text-lg">{bvn}</span>
                  <Button variant="outline" onClick={() => show("")}>
                    Hide number
                  </Button>
                </>
              ) : confirm ? (
                <>
                  <span>
                    Only view for membership checks. Your access will be logged.
                  </span>
                  <Button disabled={busy} onClick={() => open(true)}>
                    Reveal for 20 seconds
                  </Button>
                  <Button variant="ghost" onClick={() => ask(false)}>
                    Cancel
                  </Button>
                </>
              ) : (
                <Button variant="outline" onClick={() => ask(true)}>
                  View full BVN
                </Button>
              )}
            </div>
          )}
          <div className="grid gap-4 md:grid-cols-3">
            {(
              [
                ["Passport photograph", data.portrait],
                ["Selfie", data.selfie],
                ["Photo ID", data.document],
              ] as const
            ).map(
              ([label, src]) =>
                src && (
                  <figure key={label}>
                    <figcaption className="mb-2 font-medium">
                      {label}
                    </figcaption>
                    <img
                      className="max-h-96 w-full rounded-xl border bg-slate-50 object-contain"
                      src={"data:image/jpeg;base64," + src}
                      alt={label}
                      onLoad={() => mark((s) => [...new Set([...s, label])])}
                    />
                  </figure>
                ),
            )}
          </div>
          {pending && (
            <>
              <p
                className={data.verified ? "text-green-700" : "text-amber-800"}
              >
                {data.verified
                  ? "Email verified"
                  : "Waiting for email verification. Reopen this record after the member verifies."}
              </p>
              <label className="flex gap-3">
                <input
                  type="checkbox"
                  disabled={seen.length !== 3}
                  onChange={(e) => onReview(e.target.checked, data.verified)}
                />
                I have reviewed the full application, passport photograph,
                selfie and ID. I will approve only if the details match.
              </label>
            </>
          )}
        </>
      )}
    </section>
  );
}
