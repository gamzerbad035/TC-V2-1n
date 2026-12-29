"use client";
import { useState } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import type { Period } from "@/lib/reporting/records";

export function ExportButton({
  type,
  period,
  mode,
  title = "Export CSV",
  excel = false,
}: {
  type: string;
  period?: Period;
  mode?: string;
  title?: string;
  excel?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  async function download() {
    setBusy(true);
    try {
      const params = new URLSearchParams({
        ...period,
        ...(excel ? {format:"xlsx"} : {}),
        ...(mode ? { mode } : {}),
      });
      const response = await fetch(
        "/api/cooperative/export/" + type + "?" + params,
        { cache: "no-store" },
      );
      if (
        !response.ok ||
        !response.headers.get("content-type")?.startsWith(excel?"application/vnd.openxmlformats-officedocument":"text/csv")
      ) {
        const error = await response.json().catch(() => null);
        throw Error(
          error?.error ||
            "Download unavailable. Check your access and try again.",
        );
      }
      const file = URL.createObjectURL(await response.blob());
      const a = document.createElement("a");
      a.download =
        response.headers
          .get("content-disposition")
          ?.match(/filename="([^"]+)"/)?.[1] || "CoovantaOS-" + type + (excel?".xlsx":".csv");
      a.href = file;
      document.body.append(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(file), 30000);
    } catch (e) {
      toast.error(
        e instanceof Error ? e.message : "Download failed. Please retry.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <Button
      type="button"
      onClick={download}
      disabled={busy}
      className="rounded-xl bg-[#0055e7] text-white hover:bg-[#062363]"
    >
      <Download size={16} />
      {busy ? "Preparing…" : title}
    </Button>
  );
}
