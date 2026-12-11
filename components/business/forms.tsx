"use client";
import { useRef, useState, type ReactNode } from "react";
import { configure } from "@/app/business/actions";
import { Button } from "@/components/ui/button";

export function BusinessForm({
  action,
  children,
  label,
}: {
  action: string;
  children: ReactNode;
  label: string;
}) {
  const [error, setError] = useState("");
  const attempt = useRef("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="grid gap-3 sm:grid-cols-2"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        setBusy(true);
        try {
          attempt.current ||= crypto.randomUUID();
          const result = await configure(
            action,
            new FormData(form),
            attempt.current,
          );
          if (!result.error) attempt.current = "";
          setError(result.error || "Saved.");
          if (!result.error && action !== "profile") form.reset();
        } catch {
          setError(
            "Request interrupted. Refresh to check the result before retrying.",
          );
        } finally {
          setBusy(false);
        }
      }}
    >
      {children}
      <div className="sm:col-span-2">
        <Button disabled={busy}>{busy ? "Saving…" : label}</Button>
        <span role="status" className="ml-3">
          {error}
        </span>
      </div>
    </form>
  );
}
