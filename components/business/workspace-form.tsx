"use client";

import { useActionState, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { validCooperativeSubdomain } from "@/lib/cooperative-domain-policy";

export function WorkspaceForm({
  action,
  domain,
  existing,
}: {
  action: (state: string, data: FormData) => Promise<string>;
  domain: string;
  existing?: { name: string; portal_subdomain: string } | null;
}) {
  const [name, setName] = useState(existing?.name ?? "");
  const [slug, setSlug] = useState(existing?.portal_subdomain ?? "");
  const [check, setCheck] = useState<{
    slug: string;
    status: "available" | "taken" | "error";
  } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [error, submit, pending] = useActionState(action, "");
  const valid = validCooperativeSubdomain(slug);
  useEffect(() => {
    if (existing || !valid) return;
    const controller = new AbortController();
    const timeout = window.setTimeout(async () => {
      try {
        const response = await fetch(
          "/api/cooperative/subdomain?name=" + encodeURIComponent(slug),
          { signal: controller.signal, cache: "no-store" },
        );
        const result = await response.json();
        if (!response.ok || result.name !== slug) throw new Error();
        if (!controller.signal.aborted)
          setCheck({ slug, status: result.available ? "available" : "taken" });
      } catch {
        if (!controller.signal.aborted) setCheck({ slug, status: "error" });
      }
    }, 450);
    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [slug, valid, existing, attempt]);
  const status = check?.slug === slug ? check.status : null;
  const hint = !slug
    ? "Choose the address your team will use to sign in."
    : !valid
      ? "Choose an unreserved name of 3–40 lowercase letters, numbers or hyphens. Start with a letter and end with a letter or number."
      : status === "available"
        ? slug + "." + domain + " is available."
        : status === "taken"
          ? "This address is already in use. Try another name."
          : status === "error"
            ? "We couldn’t check this address."
            : "Checking address availability…";
  return (
    <form action={submit} className="grid gap-5">
      <label className="grid gap-2 text-sm font-medium">
        Business name
        <Input
          className="h-12"
          required
          name="name"
          maxLength={160}
          placeholder="Kadu Mart"
          value={name}
          readOnly={!!existing}
          onChange={(e) => setName(e.target.value)}
          autoComplete="organization"
        />
      </label>
      <div>
        <label htmlFor="pos-address" className="text-sm font-medium">
          Workspace address
        </label>
        <div className="mt-2 flex items-center rounded-md border border-input bg-background px-3 focus-within:ring-2 focus-within:ring-ring">
          <input
            id="pos-address"
            className="h-12 min-w-0 flex-1 bg-transparent outline-none"
            name="slug"
            value={slug}
            onChange={(e) => {
              setCheck(null);
              setSlug(e.target.value.toLowerCase());
            }}
            required
            maxLength={40}
            readOnly={!!existing}
            autoCapitalize="none"
            spellCheck={false}
            placeholder="kadumart"
            aria-describedby="pos-address-status"
          />
          <span className="text-sm text-muted-foreground">.{domain}</span>
        </div>
        <p
          id="pos-address-status"
          role="status"
          className="mt-2 break-words text-sm text-muted-foreground"
        >
          {existing ? "Your reserved business address." : hint}
        </p>
        {!existing && status === "error" && (
          <button
            type="button"
            className="mt-2 text-sm underline"
            onClick={() => {
              setCheck(null);
              setAttempt((a) => a + 1);
            }}
          >
            Check again
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button
        className="h-12"
        disabled={
          pending ||
          !name.trim() ||
          (!existing && (!valid || status !== "available"))
        }
      >
        {pending
          ? "Opening workspace…"
          : existing
            ? "Open workspace"
            : "Create workspace"}
      </Button>
    </form>
  );
}
