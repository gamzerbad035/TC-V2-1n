"use client";
import { useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";

function StatusButton() {
  const { pending } = useFormStatus();
  return (
    <button
      disabled={pending}
      className="rounded-md bg-primary p-3 text-primary-foreground"
    >
      {pending
        ? "Confirming your payment…"
        : "Check payment and open workspace"}
    </button>
  );
}
export function PaymentStatus({
  action,
  returned,
}: {
  action: () => Promise<void>;
  returned: boolean;
}) {
  const form = useRef<HTMLFormElement>(null);
  const requested = useRef(false);
  useEffect(() => {
    if (returned && !requested.current) {
      requested.current = true;
      form.current?.requestSubmit();
    }
  }, [returned]);
  return (
    <form ref={form} action={action}>
      <StatusButton />
    </form>
  );
}
