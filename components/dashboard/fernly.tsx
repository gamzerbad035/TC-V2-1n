// Shared Fernly card layout adapted from Code and Chill for both CoovantaOS portals.
import Link from "@/components/shared/navigation-link";
import { ArrowUpRight } from "lucide-react";
export const circle =
  "grid size-8 shrink-0 place-items-center rounded-full border border-slate-300 transition-transform group-hover:rotate-45";
export const panel =
  "fy-panel relative min-w-0 rounded-[20px] bg-white p-4 sm:p-5";
export const title = "text-[17px] font-semibold tracking-tight";
export function StatCard({
  area,
  label,
  value,
  note,
  href,
  hero,
}: {
  area: string;
  label: string;
  value: number | string;
  note: string;
  href: string;
  hero?: boolean;
}) {
  return (
    <Link
      style={{ gridArea: area }}
      href={href}
      className={
        panel +
        " @container group flex flex-col justify-between gap-3 " +
        (hero ? "fy-hero" : "")
      }
    >
      <div className="flex items-start justify-between gap-1 font-medium text-[13px] sm:text-[15px]">
        {label}
        <span
          className={circle + (hero ? " border-0 bg-white text-[#062363]" : "")}
        >
          <ArrowUpRight size={18} />
        </span>
      </div>
      <strong
        style={
          typeof value === "string"
            ? {
                fontSize:
                  "clamp(0.87rem," +
                  Math.min(21, 150 / value.length) +
                  "cqi,2.375rem)",
              }
            : undefined
        }
        className="[overflow-wrap:anywhere] text-3xl font-semibold tracking-tight tabular-nums sm:text-[38px]"
      >
        {typeof value === "number" ? value.toLocaleString("en-NG") : value}
      </strong>
      <p className={"text-xs " + (hero ? "text-blue-100" : "text-slate-500")}>
        {note}
      </p>
    </Link>
  );
}
export function Distribution({
  total,
  active,
  secondary,
  secondaryLabel,
  label,
  href,
}: {
  total: number;
  active: number;
  secondary: number;
  secondaryLabel: string;
  label: string;
  href: string;
}) {
  const pct = total ? Math.round((100 * active) / total) : 0;
  const split = total ? (180 * (active + secondary)) / total : 0;
  return (
    <section
      style={{ gridArea: "pg" }}
      className={panel + " flex min-h-64 flex-col gap-3"}
    >
      <div className="flex items-center justify-between gap-1">
        <h2 className={title}>{label}</h2>
        <Link
          className={circle}
          href={href}
          aria-label={"Manage " + label.toLowerCase()}
        >
          <ArrowUpRight size={16} />
        </Link>
      </div>
      <div className="relative mx-auto my-auto aspect-[2/1] w-full max-w-[235px] overflow-hidden">
        <div
          className="absolute inset-x-0 top-0 aspect-square rounded-full"
          style={{
            background:
              "conic-gradient(from -90deg,#0055E7 0 " +
              (total ? (180 * active) / total : 0) +
              "deg,#00B9F2 0 " +
              split +
              "deg,#e4edf9 0)",
            maskImage: "radial-gradient(circle,transparent 48%,black 49%)",
          }}
        />
        <div className="absolute inset-x-0 bottom-0 text-center">
          <strong className="text-3xl font-semibold tracking-tight">
            {total ? pct + "%" : "—"}
          </strong>
          <p className="text-xs text-slate-500">Active</p>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap justify-center gap-3 text-xs">
        {[
          ["Active", active, "#0055E7"],
          [secondaryLabel, secondary, "#00B9F2"],
          ["Other", total - active - secondary, "#dae4f4"],
        ].map(([label, n, color]) => (
          <span key={label} className="flex items-center gap-1">
            <i
              className="size-2 rounded-full"
              style={{ background: String(color) }}
            />
            {label} {n}
          </span>
        ))}
      </div>
    </section>
  );
}
