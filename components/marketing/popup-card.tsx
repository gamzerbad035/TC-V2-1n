import { Check } from "lucide-react";
import type { ReactNode } from "react";
import type { PopupOptions } from "@/lib/popup";
import { newsletterImage } from "@/lib/newsletter-image";

export const actionStyle =
  "inline-flex min-h-10 items-center justify-center rounded-xl bg-[#104fce] px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2";
export function PopupCard({
  options,
  title,
  message,
  action,
}: {
  options: PopupOptions;
  title: ReactNode;
  message: ReactNode;
  action?: ReactNode;
}) {
  const src = newsletterImage(options.image);
  return (
    <div className="min-w-0 overflow-hidden rounded-2xl bg-white text-left text-slate-900">
      {src && (
        <img
          src={src}
          alt={options.alt || ""}
          className="block max-h-[38dvh] w-full bg-slate-50 object-contain"
        />
      )}
      <div className="space-y-3 p-5 sm:p-6">
        <div className="text-xl font-semibold tracking-tight text-[#092963] [overflow-wrap:anywhere]">
          {title}
        </div>
        <div className="whitespace-pre-wrap text-sm leading-relaxed text-slate-600 [overflow-wrap:anywhere]">
          {message}
        </div>
        {options.highlights?.some((x) => x.trim()) && (
          <ul className="space-y-2 pt-1">
            {options.highlights
              .filter((x) => x.trim())
              .map((x, i) => (
                <li
                  key={i}
                  className="flex gap-2.5 text-sm leading-5 text-slate-800"
                >
                  <span className="grid size-5 shrink-0 place-items-center rounded-full bg-teal-50 text-teal-700">
                    <Check size={13} aria-hidden />
                  </span>
                  <span className="min-w-0 [overflow-wrap:anywhere]">{x}</span>
                </li>
              ))}
          </ul>
        )}
        {action && <div className="pt-2">{action}</div>}
      </div>
    </div>
  );
}
