"use client";

import { ArrowUp } from "lucide-react";
import { useEffect, useState } from "react";

export function BackToTop() {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const update = () => setVisible(window.scrollY > 360);
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("pageshow", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("pageshow", update);
    };
  }, []);
  if (!visible) return null;
  return (
    <button
      type="button"
      aria-label="Back to top"
      title="Back to top"
      data-back-to-top=""
      className="fixed bottom-[calc(1.25rem+env(safe-area-inset-bottom))] left-4 z-30 grid size-11 place-items-center rounded-full border border-blue-100 bg-white text-[#0647bf] shadow-lg transition-colors hover:bg-blue-50 focus-visible:ring-2 focus-visible:ring-primary sm:left-6"
      onClick={() => {
        document.getElementById("page-start")?.focus({ preventScroll: true });
        window.scrollTo({
          top: 0,
          behavior: window.matchMedia("(prefers-reduced-motion: reduce)")
            .matches
            ? "instant"
            : "smooth",
        });
      }}
    >
      <ArrowUp className="size-5" aria-hidden />
    </button>
  );
}
