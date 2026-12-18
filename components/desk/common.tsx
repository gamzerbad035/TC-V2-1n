"use client";
import { useState } from "react";
import { toast } from "sonner";
export const field =
  "min-w-0 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-blue-500";
export const card =
  "min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm";
export const tab =
  "rounded-lg px-3 py-2 text-sm font-medium hover:bg-slate-100 aria-pressed:bg-blue-50 aria-pressed:text-blue-700";
export const date = (s: string) =>
  new Date(s).toLocaleString("en-GB", {
    timeZone: "Africa/Lagos",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
export async function call(url: string, data?: object) {
  const r = await fetch(url, {
    cache: "no-store",
    ...(data
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        }
      : {}),
  });
  const result = await r.json().catch(() => null);
  if (!r.ok || !result)
    throw new Error(result?.error || "Please refresh and try again.");
  return result;
}
export function useAction() {
  const [busy, set] = useState(false);
  async function run(work: () => Promise<void>) {
    if (busy) return;
    set(true);
    try {
      await work();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Please try again.");
    } finally {
      set(false);
    }
  }
  return { busy, run };
}
export function Notice({ error }: { error?: Error }) {
  return (
    <p
      role="status"
      className={"my-4 text-sm " + (error ? "text-red-700" : "text-slate-500")}
    >
      {error?.message || "Loading…"}
    </p>
  );
}
