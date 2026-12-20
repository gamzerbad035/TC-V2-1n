"use client";
import { mailboxes } from "@/lib/platform-contact";
import useSWR from "swr";
import { useState, useEffect } from "react";
import { X } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { money } from "@/lib/engagement";
type Ad = {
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
export function Promotions({ user }: { user?: string }) {
  const { data } = useOffers(!!user),
    [shown, show] = useState<Ad | null>(null);
  const key = (id: string) => "coovanta:seen:" + (user || "public") + ":" + id;
  useEffect(() => {
    const first = data?.ads?.find((ad) => {
      try {
        return (
          Date.parse(ad.ends_at) > Date.now() &&
          !localStorage.getItem(key(ad.id))
        );
      } catch {
        return false;
      }
    });
    if (!first) {
      show(null);
      return;
    }
    if (
      user &&
      first.kind === "popup" &&
      document.documentElement.dataset.workspaceTour
    )
      return;
    show(first);
  }, [data, user]);
  if (!shown) return null;
  function close() {
    if (shown)
      try {
        localStorage.setItem(key(shown.id), "1");
      } catch {}
    show(null);
  }
  const link =
    shown.cta === "none" ? null : (
      <a
        onClick={close}
        className="inline-block rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white"
        href={
          shown.cta === "contact"
            ? `mailto:${mailboxes.enquiry.email}`
            : user
              ? "/subscription"
              : "/auth/register-org"
        }
      >
        {shown.cta === "contact" ? "Contact us" : "View plans"}
      </a>
    );
  return shown.kind === "popup" ? (
    <Dialog open onOpenChange={(open) => !open && close()}>
      <DialogContent>
        <DialogTitle className="break-words pr-5">{shown.title}</DialogTitle>
        <DialogDescription className="whitespace-pre-wrap break-words text-sm leading-relaxed">
          {shown.body}
        </DialogDescription>
        {link}
      </DialogContent>
    </Dialog>
  ) : (
    <aside className="relative mx-auto my-3 flex max-w-6xl flex-wrap items-center gap-3 rounded-xl border border-blue-200 bg-blue-50 p-4 pr-12 text-sm text-slate-900">
      <div className="min-w-0 flex-1 basis-60 break-words">
        <strong>{shown.title}</strong>
        <p>{shown.body}</p>
      </div>
      {link}
      <button
        aria-label="Dismiss"
        onClick={close}
        className="absolute right-3 top-3"
      >
        <X size={18} />
      </button>
    </aside>
  );
}
