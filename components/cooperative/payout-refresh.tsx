"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
export function PayoutRefresh() {
  const router = useRouter();
  useEffect(() => {
    const update = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    const id = setInterval(update, 30000);
    window.addEventListener("focus", update);
    return () => {
      clearInterval(id);
      window.removeEventListener("focus", update);
    };
  }, [router]);
  return (
    <p className="text-xs text-slate-500">
      Checking for updates every 30 seconds. For an outstanding transfer, check
      provider status in the wallet before retrying.
    </p>
  );
}
