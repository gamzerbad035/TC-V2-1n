"use client";
import { useEffect, useState, useCallback, useRef } from "react";
import { ShieldCheck, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import Link from "@/components/shared/navigation-link";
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
  needsPhotos?: boolean;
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
  summary = false,
  onReady,
}: {
  owner?: boolean;
  summary?: boolean;
  onReady?: (ok: boolean) => void;
}) {
  const [data, set] = useState<Status>(),
    [busy, working] = useState(false),
    [error, warn] = useState(""),
    [notice, say] = useState(""),
    [url, link] = useState(""),
    [selected, pick] = useState(""),
    [consent, agree] = useState(false);
  const [photos, setPhotos] = useState(false);
  const [view, setView] = useState<{
    review: string;
    selfie: string;
    document: string;
    birth_date: string;
    registered?: string;
  }>();
  async function reviewPhotos(review: string) {
    if (busy) return;
    working(true);
    warn("");
    setView(undefined);
    agree(false);
    try {
      const res = await fetch("/api/cooperative/identity-photos", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ review }),
      });
      if (!res.ok) throw Error();
      setView({ ...(await res.json()), review });
    } catch {
      warn(
        "Photos unavailable. A different owner should check this request or ask for fresh photos.",
      );
    } finally {
      working(false);
    }
  }
  async function submitPhotos(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!consent || busy) return;
    const form = new FormData(event.currentTarget);
    form.set("consent", "yes");
    working(true);
    warn("");
    say("");
    try {
      for (const key of ["selfie", "document"]) {
        const file = form.get(key);
        if (!(file instanceof File) || !file.size)
          throw Error("Select a selfie and a photo of your ID.");
        if (file.size > 2_000_000) {
          const bitmap = await createImageBitmap(file);
          const scale = Math.min(
            1,
            1500 / Math.max(bitmap.width, bitmap.height),
          );
          const canvas = document.createElement("canvas");
          canvas.width = Math.round(bitmap.width * scale);
          canvas.height = Math.round(bitmap.height * scale);
          canvas
            .getContext("2d")!
            .drawImage(bitmap, 0, 0, canvas.width, canvas.height);
          bitmap.close();
          const blob = await new Promise<Blob | null>((resolve) =>
            canvas.toBlob(resolve, "image/jpeg", 0.86),
          );
          if (!blob || blob.size > 2_000_000)
            throw Error("Choose a smaller image.");
          form.set(key, blob, key + ".jpg");
        }
      }
      const res = await fetch("/api/member/identity-photos", {
        method: "POST",
        body: form,
      });
      const out = await res.json().catch(() => null);
      if (!res.ok || !out?.saved)
        throw Error(
          out?.error || "Refresh to check submission status before retrying.",
        );
      setPhotos(false);
      agree(false);
      link("");
      say("Submitted. Checking the review status…");
      await load();
    } catch (e) {
      warn(e instanceof Error ? e.message : "Photo submission failed.");
    } finally {
      working(false);
    }
  }
  const opened = useRef(false);
  const sequence = useRef(0);
  const endpoint = owner
    ? "/api/cooperative/loan-identity"
    : "/api/member/loan-identity";
  const load = useCallback(
    async (signal?: AbortSignal) => {
      const request = ++sequence.current;
      try {
        const res = await fetch(endpoint, { cache: "no-store", signal });
        const state = await res.json();
        if (!res.ok) throw Error(state.error);
        if (signal?.aborted || request !== sequence.current) return;
        set(state);
        if (!owner && (state.state === "verified" || state.state === "pending"))
          say("");
        if (!state.checking) link("");
        onReady?.(state.state === "verified");
        warn("");
      } catch {
        if (!signal?.aborted && request === sequence.current) {
          warn("Could not refresh identity checks. Try again.");
          onReady?.(false);
        }
      }
    },
    [endpoint, onReady, owner],
  );
  useEffect(() => {
    const ctrl = new AbortController();
    void load(ctrl.signal);
    return () => ctrl.abort();
  }, [load]);
  const pending = data?.state === "pending" && !data.needsPhotos;
  useEffect(() => {
    if (owner || busy) return;
    const ctrl = new AbortController();
    const refresh = () => {
      if (document.visibilityState === "visible" && !opened.current)
        void load(ctrl.signal);
    };
    const timer = pending ? window.setInterval(refresh, 30000) : undefined;
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      ctrl.abort();
    };
  }, [load, owner, busy, pending]);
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
            ? "Ninja could not confirm your identity. Contact your cooperative or submit photos."
            : r.outcome === "review"
              ? "More evidence is needed. Please submit a selfie and ID photo below."
              : "Ninja confirmed the match. Your cooperative will review it.",
        );
        await load();
        return;
      }
      say(
        action === "retry"
          ? "The member can now submit a fresh check."
          : owner
            ? "Identity review recorded."
            : "Review requested.",
      );
      pick("");
      setView(undefined);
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
  const next = data?.checking
    ? "Finish your Ninja check"
    : data?.needsPhotos
      ? "Send your photos"
      : data?.state === "expired"
        ? "Renew verification"
        : data?.state === "retry" || data?.state === "invalidated"
          ? "Verify again"
          : "Verify identity";
  return (
    <section
      id={owner ? undefined : "identity"}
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
              : pending
                ? "Awaiting cooperative review"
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
              No pending identity reviews. Open a member’s record under Members
              to see their current status.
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
                      : r.method === "documents"
                        ? "Selfie and photo ID"
                        : "New photos required"}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => {
                    setView(undefined);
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
                      : r.method === "documents"
                        ? "Compare the selfie, photo ID, registered name and birth date. Request another check if anything is unclear."
                        : "This request needs photos. Ask the member to submit them from My profile."}
                  </p>
                  {r.method === "documents" &&
                    (view?.review === r.id ? (
                      <div className="space-y-3">
                        <p>
                          Submitted date of birth · {view.birth_date}
                          <br />
                          Register · {view.registered || "Missing"}
                        </p>
                        {(["selfie", "document"] as const).map((key) => (
                          <img
                            key={key}
                            src={"data:image/jpeg;base64," + view[key]}
                            alt={
                              key === "selfie"
                                ? "Member selfie"
                                : "Submitted photo ID"
                            }
                            className="max-h-[60vh] w-full rounded-xl bg-white object-contain"
                          />
                        ))}
                        <p>
                          Keep these photos private. Do not download or share
                          them.
                        </p>
                      </div>
                    ) : (
                      <Button
                        type="button"
                        disabled={busy || data.preview}
                        onClick={() => reviewPhotos(r.id)}
                      >
                        View private photos
                      </Button>
                    ))}
                  <p>
                    Confirming identity leaves loan and payment approvals
                    separate.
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
                      disabled={
                        !consent ||
                        busy ||
                        data.preview ||
                        !(
                          r.method === "ninja" ||
                          (r.method === "documents" && view?.review === r.id)
                        )
                      }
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
            Your cooperative approved your identity
            {data.expires ? " until " + date(data.expires) : ""}.
          </p>
        ) : pending ? (
          <p className="mt-2" role="status">
            {data.method === "ninja"
              ? "Ninja confirmed a match."
              : "Photos received."}{" "}
            Your cooperative will review your submission. This status updates
            automatically.
          </p>
        ) : summary ? (
          <Link
            className="font-medium text-blue-700 underline"
            href="/member/profile"
          >
            {next} in My profile
          </Link>
        ) : (
          <div className="mt-2 space-y-3">
            {data.state === "retry" && (
              <p role="status">
                Your previous check needs another submission. Review your
                details before trying again.
              </p>
            )}
            {["expired", "invalidated"].includes(data.state || "") && (
              <p>Your previous check is no longer valid.</p>
            )}
            <p>
              Verify once for loans, guarantees and personal deposit numbers.
              Choose one method. Your cooperative makes the final decision.
            </p>
            {data.needsPhotos && (
              <p className="rounded-lg bg-amber-50 p-3">
                Submit photos to complete your review remotely.
              </p>
            )}
            {online && !data.needsPhotos && (
              <p>
                Ninja checks your registered names and birth date against your
                NIN and a live camera check. Enter your NIN only on Ninja. Your
                cooperative reviews the result.
              </p>
            )}
            <p>
              For manual review, send a selfie, government-issued photo ID and
              date of birth to your cooperative’s authorised owner. Photos are
              removed on decision or invalidation. Pending photos expire after
              seven days and are cleared in the daily cleanup.
            </p>
            {data.checking && (
              <p role="status">
                An online check is open. Finish it in the Ninja tab and check
                the result here within one hour. Submitting photos replaces this
                check.
              </p>
            )}
            {!data.checking && data.cooldown && (
              <p>
                Another online check is available after{" "}
                {new Date(data.cooldown).toLocaleString("en-NG")}. You can still
                submit photos for review.
              </p>
            )}
            <label className="flex items-start gap-2">
              <input
                type="checkbox"
                className="mt-1 size-4 shrink-0"
                checked={consent}
                onChange={(e) => agree(e.target.checked)}
              />
              I consent to sharing the details above for my chosen identity
              check.
            </label>
            <div className="flex flex-wrap gap-2">
              {!data.preview && (
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => setPhotos(!photos)}
                >
                  {photos ? "Close photo form" : "Submit photos for review"}
                </Button>
              )}
              {online &&
                !photos &&
                !data.needsPhotos &&
                !data.checking &&
                !data.cooldown &&
                !url && (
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
            {photos && !data.preview && (
              <form
                onSubmit={submitPhotos}
                className="grid min-w-0 gap-4 rounded-xl border bg-slate-50 p-4"
              >
                <label>
                  Take a clear selfie
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    capture="user"
                    required
                    name="selfie"
                    className="mt-1 block w-full min-w-0"
                  />
                </label>
                <label>
                  Photo of your government-issued ID
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    required
                    name="document"
                    className="mt-1 block w-full min-w-0"
                  />
                </label>
                <label>
                  Date of birth
                  <input
                    type="date"
                    name="birth"
                    min="1900-01-01"
                    max={new Date().toISOString().slice(0, 10)}
                    required
                    className="mt-1 block w-full rounded-lg border bg-white p-2"
                  />
                </label>
                <p className="text-xs">
                  Use a readable JPEG, PNG or WebP. Keep your face, name and
                  date of birth visible. Cover unrelated numbers.
                </p>
                <Button disabled={!consent || busy} type="submit">
                  {busy ? "Sending…" : "Send for review"}
                </Button>
              </form>
            )}
          </div>
        ))}
    </section>
  );
}
