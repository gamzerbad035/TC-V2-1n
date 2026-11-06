"use client";
import Script from "next/script";
import { useCallback, useEffect, useRef, useState } from "react";
type Api = {
  render: (container: HTMLElement, options: Record<string, unknown>) => string;
  remove: (id: string) => void;
  reset: (id: string) => void;
};
declare global {
  interface Window {
    turnstile?: Api;
  }
}
function Turnstile({
  action,
  onToken,
}: {
  action: string;
  onToken: (token: string) => void;
}) {
  const container = useRef<HTMLDivElement>(null),
    id = useRef<string | null>(null);
  const [loaded, setLoaded] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    if (!loaded || !container.current || !window.turnstile) return;
    id.current = window.turnstile.render(container.current, {
      sitekey: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY,
      action,
      theme: "auto",
      callback: (token: string) => {
        setError("");
        onToken(token);
      },
      "expired-callback": () => onToken(""),
      "error-callback": () => {
        onToken("");
        setError("Security check could not load. Please retry.");
      },
    });
    return () => {
      if (id.current && window.turnstile) window.turnstile.remove(id.current);
      id.current = null;
    };
  }, [loaded, action, onToken]);
  return (
    <div className="my-4 space-y-2">
      <Script
        id="cloudflare-turnstile"
        src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
        onReady={() => setLoaded(true)}
        onError={() =>
          setError("Security check could not load. Please refresh this page.")
        }
      />
      <div ref={container} />
      {error && (
        <div role="alert" className="text-sm text-red-500">
          {error}{" "}
          <button
            type="button"
            className="underline"
            onClick={() => {
              if (id.current && window.turnstile) {
                setError("");
                window.turnstile.reset(id.current);
              } else window.location.reload();
            }}
          >
            Retry
          </button>
        </div>
      )}
    </div>
  );
}
export function useTurnstile(action: "login" | "signup") {
  const [token, setToken] = useState(""),
    [generation, setGeneration] = useState(0);
  const reset = useCallback(() => {
    setToken("");
    setGeneration((g) => g + 1);
  }, []);
  const configured = !!process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  return {
    token,
    reset,
    ready: !configured || !!token,
    field: configured ? (
      <Turnstile key={generation} action={action} onToken={setToken} />
    ) : null,
  };
}
