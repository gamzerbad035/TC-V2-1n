"use client";

import { useEffect, useState } from "react";
import { Cookie, LockKeyhole } from "lucide-react";
import { Analytics } from "@vercel/analytics/next";
import { usePathname } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import {
  filterPageView,
  publicWebsite,
  readChoice,
  saveChoice,
  type CookieChoice,
} from "@/lib/website-preferences";

export function CookiePreferences() {
  const path = usePathname();
  const [site, setSite] = useState(false);
  const [choice, setChoice] = useState<CookieChoice | null>(null);
  const [open, setOpen] = useState(false);
  const [analytics, setAnalytics] = useState(false);

  useEffect(() => {
    function refresh() {
      setSite(publicWebsite(new URL(location.href)));
      setChoice(readChoice());
    }
    refresh();
    window.addEventListener("pageshow", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener("pageshow", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [path]);

  function save(value: CookieChoice) {
    const saved = saveChoice(value);
    setChoice(saved ? value : "essential");
    setOpen(false);
    if (!saved) {
      toast.error(
        "Your browser blocked the preference cookie. Analytics are off for this page.",
      );
    } else if (open) {
      toast.success("Cookie preferences saved.");
    }
  }

  return (
    <>
      {site && choice === "analytics" && (
        <Analytics beforeSend={filterPageView} />
      )}
      {site && !choice && !open && (
        <aside
          aria-label="Cookie preferences"
          data-cookie-notice=""
          className="fixed inset-x-3 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-40 mx-auto max-h-[65dvh] max-w-[25rem] overflow-y-auto rounded-2xl border border-[#dbe6f5] bg-white p-3.5 text-left text-[#10254b] shadow-[0_12px_50px_-12px_#092a603d] sm:inset-x-auto sm:right-6 sm:p-5"
        >
          <div className="flex items-center gap-2.5">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#eaf3ff] text-[#0055e7]">
              <Cookie className="size-5" aria-hidden="true" />
            </span>
            <h2 className="font-heading text-base font-semibold tracking-tight">
              Your cookie choices
            </h2>
          </div>
          <p className="mt-2.5 text-[13px] leading-5 text-[#465874]">
            Cookies keep sign-in secure. May we also count visits to public pages?{" "}
            <a
              href="/privacy#cookies"
              className="font-medium text-[#004bc6] underline underline-offset-2"
            >
              Learn more
            </a>
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2.5">
            <Button
              type="button"
              variant="outline"
              className="h-11 rounded-xl border-blue-200 bg-white px-1 text-xs font-semibold text-[#004bc6] hover:bg-blue-50 sm:text-sm"
              onClick={() => save("essential")}
            >
              Essential only
            </Button>
            <Button
              type="button"
              className="h-11 rounded-xl bg-[#0055e7] px-1 text-xs font-semibold text-white hover:bg-[#0047be] sm:text-sm"
              onClick={() => save("analytics")}
            >
              Allow analytics
            </Button>
          </div>
        </aside>
      )}
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (next) setAnalytics(readChoice() === "analytics");
          setOpen(next);
        }}
      >
        <DialogTrigger
          type="button"
          className="text-left text-muted-foreground transition-colors hover:text-primary"
        >
          Cookie settings
        </DialogTrigger>
        <DialogContent className="max-h-[90dvh] overflow-y-auto rounded-2xl bg-card sm:max-w-md">
          <DialogTitle className="font-heading text-xl">
            Cookie settings
          </DialogTitle>
          <DialogDescription>
            Choose how CoovantaOS uses this browser. You can change your choice
            here at any time.
          </DialogDescription>
          <div className="divide-y rounded-xl border px-4 text-sm">
            <div className="py-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong className="font-semibold">Essential cookies</strong>
                <span className="flex items-center gap-1 text-xs text-muted-foreground">
                  <LockKeyhole className="size-3" aria-hidden="true" /> Always
                  on
                </span>
              </div>
              <p className="mt-2 text-muted-foreground">
                Keep you signed in, protect your account and remember your
                cookie choice for 180 days.
              </p>
            </div>
            <div className="py-4">
              <div className="flex items-center justify-between gap-3">
                <label htmlFor="site-analytics" className="font-semibold">
                  Website analytics
                </label>
                <Switch
                  id="site-analytics"
                  checked={analytics}
                  onCheckedChange={setAnalytics}
                  aria-describedby="analytics-details"
                />
              </div>
              <p id="analytics-details" className="mt-2 text-muted-foreground">
                Vercel Web Analytics counts visits to public pages.
                Registration, sign-in and account pages are excluded.
              </p>
            </div>
          </div>
          <Button
            type="button"
            className="h-11"
            onClick={() => save(analytics ? "analytics" : "essential")}
          >
            Save preferences
          </Button>
        </DialogContent>
      </Dialog>
    </>
  );
}
