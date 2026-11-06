"use client";
import { useApplicationPathname } from "@/components/auth/portal-host";
import { useEffect } from "react";

export function SessionTimeout() {
  const path = useApplicationPathname();
  useEffect(() => {
    const portal =
      path.startsWith("/member/") &&
      ![
        "/member/login",
        "/member/signup",
        "/member/forgot-password",
        "/member/account-action",
      ].includes(path)
        ? "member"
        : path.startsWith("/auth/cooperative")
          ? "cooperative"
          : path.startsWith("/auth/super_admin") &&
              path !== "/auth/super_admin/login"
            ? "platform"
            : path.startsWith("/staff/") &&
                !["/staff/login", "/staff/setup"].includes(path)
              ? "staff"
              : null;
    if (!portal) return;
    const login = {
      member: "/member/login",
      cooperative: "/auth/login",
      platform: "/auth/super_admin/login",
      staff: "/staff/login",
    }[portal];
    let stopped = false,
      busy = false;
    let timer: ReturnType<typeof setTimeout>;
    async function check() {
      if (busy || stopped) return;
      busy = true;
      try {
        const response = await fetch(
          `/api/auth/session-lifetime?portal=${portal}`,
          { cache: "no-store" },
        );
        if (!response.ok) return;
        const data = await response.json();
        if (stopped) return;
        const remaining = data.expiresAt ? data.expiresAt - data.serverTime : 0;
        if (remaining <= 0) {
          const logout = await fetch("/api/auth/sign-out", { method: "POST" });
          if (logout.ok && !stopped)
            window.location.replace(login + "?expired=1");
        } else {
          clearTimeout(timer);
          timer = setTimeout(check, remaining);
        }
      } catch {
        /* An outage is retried, never reported as an expired session. */
      } finally {
        busy = false;
      }
    }
    void check();
    const interval = setInterval(check, 60_000);
    const visible = () => {
      if (document.visibilityState === "visible") void check();
    };
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", visible);
    return () => {
      stopped = true;
      clearTimeout(timer);
      clearInterval(interval);
      window.removeEventListener("focus", check);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [path]);
  return null;
}
