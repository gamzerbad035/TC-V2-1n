"use client";
import { usePublicMode } from "@/components/landing/public-mode";
import { mailboxes } from "@/lib/platform-contact";
import useSWR from "swr";
import { useState, useEffect, useRef } from "react";
import { X } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { money } from "@/lib/engagement";
import { eligiblePopup, type PopupOptions } from "@/lib/popup";
import { PopupCard, actionStyle } from "./popup-card";
import Link from "@/components/shared/navigation-link";
type Ad = PopupOptions & {
  title: string;
  body: string;
  id: string;
  kind: string;
  cta: string;
  ends_at: string;
};
export function useOffers(dashboard: boolean) {
  return useSWR<{
    ads: Ad[];
    prices: Record<string, number>;
    base: Record<string, number>;
    revision: number;
  }>(
    dashboard ? "/api/offers?view=dashboard" : "/api/offers",
    async (url) => {
      const r = await fetch(url);
      if (!r.ok) throw Error();
      return r.json();
    },
    { refreshInterval: 60000, shouldRetryOnError: false },
  );
}
export function OfferPrice({
  plan,
  dashboard = false,
  override,
}: {
  plan: string;
  dashboard?: boolean;
  override?: number;
}) {
  const { data, error } = useOffers(dashboard),
    base = data?.base?.[plan],
    amount = override ?? data?.prices?.[plan];
  if (plan === "trial") return <>Free</>;
  if (!base)
    return error ? (
      <span className="text-sm">Price unavailable</span>
    ) : (
      <span
        aria-label="Loading price"
        className="inline-block h-[.85em] w-[4em] rounded bg-slate-200 motion-safe:animate-pulse"
      />
    );
  return amount && amount < base ? (
    <span className="inline-flex flex-wrap items-baseline gap-x-2">
      <s className="text-sm font-normal opacity-80">{money(base)}</s>
      <span>{money(amount)}</span>
    </span>
  ) : (
    <>{money(amount ?? base)}</>
  );
}
function storageKey(ad: Ad, user?: string) {
  return "coovanta:seen:" + (user || "public") + ":" + ad.id;
}
function remembered(ad: Ad, user?: string) {
  try {
    return (ad.frequency === "session" ? sessionStorage : localStorage).getItem(
      storageKey(ad, user),
    );
  } catch {
    return null;
  }
}
function remember(ad: Ad, user?: string) {
  if (ad.frequency === "page") return;
  try {
    (ad.frequency === "session" ? sessionStorage : localStorage).setItem(
      storageKey(ad, user),
      String(Date.now()),
    );
  } catch {}
}


export function Promotions({
  user,
  page = "home",
}: {
  user?: string;
  page?: "home" | "contact";
}) {
  const paused = usePublicMode() !== "open" && !user;
  const { data } = useOffers(!!user);
  const [shown, show] = useState<Ad | null>(null);
  const [hideBanner, hide] = useState(false);
  const [keepOpen, keep] = useState(false);
  const presented = useRef(false);
  const ads = data?.ads;
  const where = user ? "dashboard" : page;
  // Keep banner dismissal independent. A newer banner must not bury a popup.
  const banner =
    page === "home" &&
    !hideBanner &&
    ads?.find(
      (a) =>
        a.kind === "banner" &&
        Date.parse(a.ends_at) > Date.now() &&
        !remembered(a, user),
    );
  useEffect(() => {
    if (!ads || presented.current) return;
    const ad = ads.find(
      (a) =>
        a.kind === "popup" &&
        Date.parse(a.ends_at) > Date.now() &&
        eligiblePopup(a, where, remembered(a, user), Date.now()),
    );
    if (!ad) return;
    let timer: number;
    function open() {
      if (!ad || presented.current || Date.parse(ad.ends_at) <= Date.now())
        return;
      if (
        document.hidden ||
        document.documentElement.dataset.workspaceTour ||
        document.querySelector('[role="dialog"][data-state="open"]') ||
        document.activeElement?.matches("input,textarea,[contenteditable=true]")
      ) {
        timer = window.setTimeout(open, 1000);
        return;
      }
      if (!eligiblePopup(ad, where, remembered(ad, user), Date.now())) return;
      presented.current = true;
      remember(ad, user);
      show(ad);
    }
    const schedule = () => {
      timer = window.setTimeout(open, (ad.delay ?? 0) * 1000);
    };
    if (document.readyState === "complete") schedule();
    else window.addEventListener("load", schedule, { once: true });
    return () => {
      window.removeEventListener("load", schedule);
      window.clearTimeout(timer);
    };
  }, [ads, user, where]);
  useEffect(() => {
    if (!shown) return;
    if (!ads?.some((a) => a.id === shown.id)) {
      show(null);
      return;
    }
    let timer: number;
    const expire = () => {
      const left = Date.parse(shown.ends_at) - Date.now();
      if (left <= 0) {
        show(null);
        return;
      }
      timer = window.setTimeout(expire, Math.min(left, 2147483647));
    };
    expire();
    return () => window.clearTimeout(timer);
  }, [shown, ads]);
  useEffect(() => {
    if (!shown?.duration || keepOpen) return;
    const timer = window.setTimeout(() => show(null), shown.duration * 1000);
    return () => window.clearTimeout(timer);
  }, [shown, keepOpen]);
  function action(ad: Ad, close: () => void) {
    if (ad.cta === "contact")
      return (
        <a
          href={`mailto:${mailboxes.enquiry.email}`}
          className={actionStyle}
          onClick={close}
        >
          Contact us
        </a>
      );
    if (ad.cta === "plans")
      return (
        <Link
          className={actionStyle}
          href={user ? "/auth/cooperative/subscription" : paused ? "/auth/track-application" : "/auth/register-org"}
          onClick={close}
        >
          {paused ? "Track application" : "View plans"}
        </Link>
      );
    return null;
  }
  return (
    <>
      {banner && (
        <aside className="relative mx-auto my-3 flex max-w-6xl flex-wrap items-center gap-3 rounded-xl border border-blue-200 bg-blue-50 p-4 pr-12 text-sm text-slate-900">
          <div className="min-w-0 flex-1 basis-60 break-words">
            <strong>{banner.title}</strong>
            <p>{banner.body}</p>
          </div>
          {action(banner, () => {
            remember(banner, user);
            hide(true);
          })}
          <button
            type="button"
            aria-label="Dismiss"
            onClick={() => {
              remember(banner, user);
              hide(true);
            }}
            className="absolute right-3 top-3"
          >
            <X size={18} />
          </button>
        </aside>
      )}
      {shown && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) show(null);
          }}
        >
          <DialogContent
            showCloseButton={false}
            className="max-h-[90dvh] gap-0 overflow-y-auto rounded-2xl border-0 p-0 sm:max-w-md"
            onPointerDown={() => keep(true)}
            onKeyDown={() => keep(true)}
            onWheel={() => keep(true)}
          >
            <div className="sticky top-0 z-10 flex items-center justify-between border-b bg-white px-5 py-2">
              <span className="text-sm font-semibold text-[#092963]">
                Coovanta<span className="text-blue-700">OS</span>
              </span>
              <div className="flex items-center gap-2">
                {!!shown.duration && !keepOpen && (
                  <button
                    type="button"
                    className="text-xs text-blue-700"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => keep(true)}
                  >
                    Keep open
                  </button>
                )}
                <button
                  type="button"
                  aria-label="Close popup"
                  onClick={() => show(null)}
                  className="grid size-9 place-items-center rounded-full bg-slate-100 hover:bg-slate-200"
                >
                  <X size={17} />
                </button>
              </div>
            </div>
            <PopupCard
              options={shown}
              title={
                <DialogTitle className="text-xl leading-snug">
                  {shown.title}
                </DialogTitle>
              }
              message={
                <DialogDescription className="leading-relaxed text-slate-600">
                  {shown.body}
                </DialogDescription>
              }
              action={action(shown, () => show(null))}
            />
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
