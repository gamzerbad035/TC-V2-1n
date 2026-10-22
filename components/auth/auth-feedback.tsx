"use client";
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { toast } from "sonner";
import { consumeAuthNotice } from "@/lib/auth-feedback";
export function AuthFeedback() {
  const path = usePathname();
  useEffect(() => {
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
