"use client";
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
        if (active) show(x.sandbox === true);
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
        const location = new URL(result.url);
        if (location.origin !== "https://web.voveid.net") throw Error();
        link(location.href);
        say(
          "Open the test in a new tab. Come back here to retrieve the result.",
        );
      } else
        say(
          result.result === "matched"
            ? "Sandbox match confirmed. This test does not approve your application."
            : result.result === "pending"
              ? "Test still pending. Finish the hosted check and try again."
              : "No confirmed match. Review the test session in VOVE.",
        );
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
          <h4 className="font-medium">VOVE ID · Sandbox only</h4>
          <p>
            Use provider test documents and simulated identity data only. Do not
            enter a real NIN or submit a real selfie. This test has no effect on
            registration.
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
            I am using test data and agree to launch the VOVE sandbox.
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
                  Open VOVE test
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
