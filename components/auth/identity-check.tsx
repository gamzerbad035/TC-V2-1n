"use client";
import { premblyLink } from "@/lib/prembly-link";
import { useState, useEffect, useRef } from "react";
const endpoint = "/api/cooperative/registration-identity";
export function IdentityCheck({
  email,
  name,
  date,
}: {
  email: string;
  name: string;
  date: string;
}) {
  const [enabled, show] = useState(false),
    [consent, agree] = useState(false),
    [url, link] = useState(""),
    [note, say] = useState(""),
    [busy, wait] = useState(false);
  const locker = useRef(false);
  useEffect(() => {
    let active = true;
    fetch(endpoint, { cache: "no-store" })
      .then((r) => r.json())
      .then((x) => {
        if (active) show(x.provider === "prembly" && x.sandbox === true);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  async function check(action: "start" | "status") {
    if (!consent || locker.current) return;
    locker.current = true;
    wait(true);
    say("");
    try {
      const r = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, email, name, date, testOnly: true }),
      });
      const result = await r.json();
      if (!r.ok) {
        say(result.error || "The test could not be completed.");
        return;
      }
      if (action === "start") {
        link(premblyLink(result.url));
        say("Open Prembly in a new tab, then return here to check the result.");
      } else if (result.result === "expired") {
        link("");
        say("The test session expired. Prepare a new test.");
      } else if (result.result === "completed") {
        link("");
        agree(false);
        say(
          "Prembly sandbox session completed. This does not approve an application.",
        );
      } else {
        say(
          result.result === "pending"
            ? "The session is still in progress. Complete it in Prembly and check again."
            : "This test needs review in the Prembly dashboard.",
        );
      }
    } catch {
      say("Unable to confirm the sandbox result. Try again later.");
    } finally {
      locker.current = false;
      wait(false);
    }
  }
  const button =
    "rounded-lg bg-blue-700 px-3 py-2 font-medium text-white disabled:opacity-50";
  return (
    <section className="mx-auto max-w-xl space-y-2 rounded-xl border bg-white p-4 text-sm">
      <h3 className="font-semibold">Administrator identity</h3>
      <p className="leading-6 text-slate-600">
        Our team will check {name} against the signed resolution and confirm
        their authority with the cooperative. Email confirmation alone does not
        approve the account.
      </p>
      {enabled && (
        <div className="space-y-3 border-t pt-3">
          <h4 className="font-medium">Prembly · Sandbox</h4>
          <p>
            This test uses sample details for the NIN and liveness check. Never
            use a real NIN or selfie. If asked for a live camera capture, close
            the test.
          </p>
          <label className="flex items-start gap-2">
            <input
              type="checkbox"
              className="mt-1"
              disabled={busy}
              checked={consent}
              onChange={(e) => {
                agree(e.target.checked);
                link("");
                say("");
              }}
            />
            I agree to open a Prembly test session with sample details.
          </label>
          <div className="flex flex-wrap gap-2">
            {url ? (
              <>
                <a
                  href={url}
                  target="_blank"
                  rel="noreferrer noopener"
                  referrerPolicy="no-referrer"
                  className={button}
                >
                  Open Prembly test
                </a>
                <button
                  type="button"
                  className="rounded-lg border px-3 py-2"
                  disabled={busy}
                  onClick={() => check("status")}
                >
                  Check result
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={busy || !consent}
                className={button}
                onClick={() => check("start")}
              >
                Prepare test
              </button>
            )}
          </div>
          <p role="status">{busy ? "Checking…" : note}</p>
        </div>
      )}
    </section>
  );
}
