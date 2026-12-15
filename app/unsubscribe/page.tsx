"use client";
import { useState } from "react";
import { AuthShell } from "@/components/auth/auth-shell";
import { Button } from "@/components/ui/button";
export default function Page() {
  const [message, set] = useState("");
  async function stop() {
    try {
      const r = await fetch("/api/unsubscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token: new URL(location.href).searchParams.get("token"),
        }),
      });
      if (!r.ok) throw Error();
      set("You’ve unsubscribed from newsletters and updates.");
    } catch {
      set(
        "This link is unavailable. Try your latest newsletter or contact info@coovantaos.com.ng.",
      );
    }
  }
  return (
    <AuthShell
      title="Email preferences"
      description="Billing and security messages will continue."
    >
      {message ? (
        <p role="status">{message}</p>
      ) : (
        <Button className="w-full" onClick={stop}>
          Unsubscribe from newsletters and updates
        </Button>
      )}
    </AuthShell>
  );
}
