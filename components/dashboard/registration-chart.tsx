"use client";
import { useState } from "react";
import type { RegistrationSeries } from "@/lib/registration-series";
import { panel, title } from "./fernly";
export function RegistrationChart({
  series,
  label = "Registrations",
}: {
  series: RegistrationSeries | null;
  label?: string;
}) {
  const [monthly, mode] = useState(false);
  if (!series)
    return (
      <section className={panel} style={{ gridArea: "an" }}>
        <h2 className={title}>{label}</h2>
        <p className="mt-4 text-sm text-slate-500">
          Registration history is unavailable.
        </p>
      </section>
    );
  const bins = monthly ? series.months : series.days;
  const peak = Math.max(1, ...bins.map((b) => b.count));
  return (
    <section style={{ gridArea: "an" }} className={panel}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className={title}>{label}</h2>
        <select
          value={monthly ? "m" : "d"}
          onChange={(e) => mode(e.target.value === "m")}
          aria-label="Registration period"
          className="rounded-full border px-3 py-1.5 text-xs"
        >
          <option value="d">Last 7 days</option>
          <option value="m">Last 7 months</option>
        </select>
      </div>
      <ol className="mt-5 grid h-40 grid-cols-7 gap-1.5 sm:gap-3">
        {bins.map(({ count, label, full }, i) => (
          <li
            key={full}
            title={full + " · " + count}
            aria-label={full + " · " + count}
            className="flex min-w-0 flex-col items-center gap-2 text-xs"
          >
            <div className="fy-hatch relative flex w-full max-w-12 flex-1 items-end rounded-full">
              <span
                className={
                  "w-full rounded-full transition-all " +
                  (i === 6 ? "bg-[#00b9f2]" : "bg-[#0055e7]")
                }
                style={{ height: (count / peak) * 100 + "%" }}
              />
              <b
                className={
                  "absolute inset-x-0 bottom-2 text-center text-xs " +
                  (count
                    ? "rounded-full bg-white/95 mx-auto w-fit min-w-5 px-1 py-0.5 text-[#062363]"
                    : "text-slate-700")
                }
              >
                {count < 1000
                  ? count
                  : count.toLocaleString("en-NG", {
                      notation: "compact",
                      maximumFractionDigits: 1,
                    })}
              </b>
            </div>
            <span className="text-slate-500">{label}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
