"use client";
import { useApplicationPathname } from "@/components/auth/portal-host";
import { useEffect } from "react";

import { toast } from "sonner";
import { consumeAuthNotice } from "@/lib/auth-feedback";
export function AuthFeedback() {
  const path = useApplicationPathname();
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("expired") === "1") {
      toast.info("Your session has expired. Please sign in again.");
      const url = new URL(window.location.href);
      url.searchParams.delete("expired");
      window.history.replaceState(window.history.state, "", url);
    }
    const notice = consumeAuthNotice(path);
    if (notice === "signed_in")
      toast.success("Signed in successfully", {
        description: "Welcome back to your workspace.",
      });
    if (notice === "signed_out")
      toast.success("You’re signed out", {
        description: "Your session on this browser has ended.",
      });
  }, [path]);
  return null;
}
