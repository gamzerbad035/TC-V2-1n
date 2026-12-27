"use client";
import { useEffect, useState, useCallback, useRef } from "react";
import { ShieldCheck, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ninjaLink } from "@/lib/ninja-url.mjs";
type Review = {
  id: string;
  name: string;
  number: string;
  requested: string;
  method: string;
  reference?: string;
};
type Status = {
  method?: string;
  state?: string;
  preview?: boolean;
  checking?: boolean;
  cooldown?: string;
  live?: boolean;
  expires?: string;
  reviews?: Review[];
};
const date = (s: string) =>
  new Date(s).toLocaleDateString("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
const panel =
  "rounded-2xl border border-slate-200 bg-white p-4 text-sm leading-6 text-slate-700 sm:p-5";
export function Identity({
  owner = false,
  onReady,
}: {
  owner?: boolean;
  onReady?: (ok: boolean) => void;
}) {
  const [data, set] = useState<Status>(),
    [busy, working] = useState(false),
    [error, warn] = useState(""),
    [notice, say] = useState(""),
    [url, link] = useState(""),
    [selected, pick] = useState(""),
    [consent, agree] = useState(false);
  const opened = useRef(false);
  const endpoint = owner
    ? "/api/cooperative/loan-identity"
    : "/api/member/loan-identity";
  const load = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const res = await fetch(endpoint, { cache: "no-store", signal });
        const state = await res.json();
        if (!res.ok) throw Error(state.error);
        if (signal?.aborted) return;
        set(state);
        if (!state.checking) link("");
        onReady?.(state.state === "verified");
        warn("");
      } catch {
        if (!signal?.aborted) {
          warn("Could not refresh identity checks. Try again.");
          onReady?.(false);
        }
      }
    },
    [endpoint, onReady],
  );
  useEffect(() => {
    const ctrl = new AbortController();
    void load(ctrl.signal);
    return () => ctrl.abort();
  }, [load]);
  async function act(action: string, review?: string) {
    if (busy) return;
    working(true);
    warn("");
    say("");
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          review,
          matched: consent,
          evidence: consent,
          consent,
        }),
      });
      const r = await res.json();
      if (!res.ok) throw Error(r.error || "Please try again.");
      if (r.url) {
        opened.current = false;
        link(ninjaLink(r.url));
        await load();
        return;
      }
      if (r.outcome) {
        if (r.outcome === "pending") {
          say(
            "Your check is still in progress. Finish on Ninja and check again.",
          );
          return;
        }
        link("");
        agree(false);
        say(
          r.outcome === "failed"
            ? "Ninja could not confirm your identity. Contact your cooperative or request in-person review."
            : r.outcome === "review"
              ? "More evidence is needed. Take your original photo ID to your cooperative."
              : "Ninja confirmed the match. Your cooperative will review it.",
        );
        await load();
        return;
      }
      say(
        action === "retry"
          ? "Member asked to return for another check."
          : owner
            ? "Identity review recorded."
            : "Review requested.",
      );
      pick("");
      agree(false);
      link("");
      await load();
    } catch (e) {
      warn(
        e instanceof Error
          ? e.message
          : "Unable to confirm. Refresh before trying again.",
      );
    } finally {
      working(false);
    }
  }
  // A return to the tab is only a cue to fetch the server's own result.
  // Never read an outcome or verification ID from a redirect URL.
  useEffect(() => {
    if (owner || !consent || busy || !data?.checking || !url) return;
    const resume = () => {
      if (!opened.current || document.visibilityState !== "visible") return;
      opened.current = false;
      void act("status");
    };
    window.addEventListener("focus", resume);
    document.addEventListener("visibilitychange", resume);
    return () => {
      window.removeEventListener("focus", resume);
      document.removeEventListener("visibilitychange", resume);
    };
  });
  const ok = data?.state === "verified";
  const online = data?.live;
  const rows = data?.reviews || [];
  return (
    <section
      className={panel}
      aria-label={owner ? "Identity reviews" : "Member identity"}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="inline-flex items-center gap-2 font-semibold text-[#092963]">
          <ShieldCheck className="size-5 text-blue-700" />
          {owner
            ? "Identity reviews"
            : ok
              ? "Identity verified"
              : "Member identity"}
          {owner && data ? (
            <span className="rounded-full bg-blue-50 px-2 text-xs text-blue-800">
              {rows.length}
              {rows.length === 50 ? "+" : ""} pending
            </span>
          ) : null}
        </h3>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={busy}
          onClick={() => void load()}
        >
          <RefreshCw className="mr-1 size-4" />
          Refresh
        </Button>
      </div>
      {error && (
        <p role="alert" className="my-2 text-red-700">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="my-2 font-medium text-blue-800">
          {notice}
        </p>
      )}
      {!data && !error && <p role="status">Checking records…</p>}
      {owner && data && (
        <>
          {!rows.length && (
            <p>
              New borrower and guarantor identity requests will appear here.
            </p>
          )}
          {rows.map((r) => (
            <div key={r.id} className="mt-3 border-t pt-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-semibold">
                    {r.name} · {r.number}
                  </p>
                  <p className="text-xs text-slate-600">
                    {date(r.requested)} ·{" "}
                    {r.method === "ninja"
                      ? "Ninja · matched"
                      : r.method === "ninja_review"
                        ? "Ninja · original ID required"
                        : "In-person check"}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => {
                    pick(r.id === selected ? "" : r.id);
                    agree(false);
                  }}
                >
                  {selected === r.id ? "Close" : "Review"}
                </Button>
              </div>
              {selected === r.id && (
                <div className="mt-3 space-y-3 rounded-xl bg-slate-50 p-4">
                  <p>
                    {r.method === "ninja"
                      ? "Ninja matched the member’s registered names, birth date, NIN record, face and liveness. Check this member against your register before confirming. Reference " +
                        r.reference
                      : "Meet the member in person. Compare their face and original government-issued photo ID with the name and date of birth in your register."}
                  </p>
                  <p>
                    Do not copy an ID number or upload a photograph. This check
                    does not approve a loan or mandate.
                  </p>
                  <label className="flex items-start gap-2">
                    <input
                      type="checkbox"
                      className="mt-1 size-4 shrink-0"
                      checked={consent}
                      onChange={(e) => agree(e.target.checked)}
                    />
                    I independently checked the evidence and confirmed this
                    person matches the membership record.
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      disabled={!consent || busy || data.preview}
                      onClick={() => act("verify", r.id)}
                    >
                      Confirm identity
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={busy || data.preview}
                      onClick={() => act("retry", r.id)}
                    >
                      Request another check
                    </Button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </>
      )}
      {!owner &&
        data &&
        (ok ? (
          <p className="text-emerald-800">
            Valid {data.expires ? "until " + date(data.expires) : ""}. Your
            cooperative assesses the loan separately.
          </p>
        ) : data.state === "pending" ? (
          <p className="mt-2">
            Awaiting cooperative review.{" "}
            {data.method === "ninja"
              ? "Your cooperative will confirm the Ninja result."
              : "Bring your original government-issued photo ID to your cooperative."}{" "}
            Return here and refresh after confirmation.
          </p>
        ) : (
          <div className="mt-2 space-y-3">
            {data.state === "retry" && (
              <p role="status">
                Contact your cooperative to correct the details and request
                another check.
              </p>
            )}
            {["expired", "invalidated"].includes(data.state || "") && (
              <p>Your previous check is no longer valid.</p>
            )}
            <p>
              Before borrowing, guaranteeing a loan or replacing bank details,
              confirm your identity once. Checks are valid for up to one year.
              Changes to your details may require another check.
            </p>
            <p>
              For in-person review, request a check and take your original photo
              ID to the cooperative. CoovantaOS records the decision and review
              dates.
            </p>
            {data.live && (
              <p>
                For online verification, we send Ninja your first name, last
                name and date of birth from the membership register. Enter your
                NIN and complete a live camera check on Ninja’s page. CoovantaOS
                stores the reference and result. Your cooperative reviews the
                result separately.
              </p>
            )}
            {data.checking && (
              <p role="status">
                An online check is open. Finish it in the Ninja tab and check
                the result here within one hour. Requesting in-person review
                replaces this check.
              </p>
            )}
            {!data.checking && data.cooldown && (
              <p>
                Another online check is available after{" "}
                {new Date(data.cooldown).toLocaleString("en-NG")}. You can still
                request an in-person check.
              </p>
            )}
            <label className="flex items-start gap-2">
              <input
                type="checkbox"
                className="mt-1 size-4 shrink-0"
                checked={consent}
                onChange={(e) => agree(e.target.checked)}
              />
              I agree to this identity check for loan, guarantee or bank account
              requests.
            </label>
            <div className="flex flex-wrap gap-2">
              {!data.preview && (
                <Button
                  type="button"
                  disabled={busy || !consent}
                  onClick={() => act("request")}
                >
                  Request in-person review
                </Button>
              )}
              {online && !data.checking && !data.cooldown && !url && (
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy || !consent}
                  onClick={() => act("start")}
                >
                  Verify with Ninja
                </Button>
              )}
              {online && (url || data.checking) && consent && (
                <>
                  {url && (
                    <a
                      className="self-center font-semibold text-blue-700 underline"
                      href={url}
                      onClick={() => {
                        opened.current = true;
                      }}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Open Ninja
                    </a>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy}
                    onClick={() => act("status")}
                  >
                    Check result
                  </Button>
                </>
              )}
            </div>
          </div>
        ))}
    </section>
  );
}
