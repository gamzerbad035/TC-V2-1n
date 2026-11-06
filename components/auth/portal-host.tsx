"use client";
import { createContext, useContext, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { applicationPathname, portalHref } from "@/lib/portal-domains";
type CooperativePortal = {
  name: string;
  cooperativeId: string;
  registrationId?: string;
};
const PortalHost = createContext<{
  host: string;
  cooperative?: CooperativePortal;
}>({ host: "" });
export function PortalHostProvider({
  host,
  cooperative,
  children,
}: {
  host: string;
  cooperative?: CooperativePortal;
  children: ReactNode;
}) {
  return (
    <PortalHost.Provider value={{ host, cooperative }}>
      {children}
    </PortalHost.Provider>
  );
}
export function useApplicationPathname() {
  return applicationPathname(useContext(PortalHost).host, usePathname());
}
export function usePortalHref() {
  const { host } = useContext(PortalHost);
  return (href: string) => (host ? portalHref(href, "https://" + host) : href);
}
export function usePortalHost() {
  return useContext(PortalHost).host;
}
export function useCooperativePortal() {
  return useContext(PortalHost).cooperative;
}
export function CooperativePortalIdentity() {
  const cooperative = useCooperativePortal();
  return cooperative ? (
    <div className="mb-5 rounded-lg border border-primary/20 bg-primary/5 px-4 py-3">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        Cooperative portal
      </p>
      <p className="mt-1 font-semibold">{cooperative.name}</p>
      <p className="font-mono text-xs text-muted-foreground">
        {cooperative.cooperativeId}
      </p>
      <nav
        aria-label="Cooperative portals"
        className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-sm font-medium"
      >
        <a className="underline-offset-4 hover:underline" href="/member">
          Members
        </a>
        <a className="underline-offset-4 hover:underline" href="/staff">
          Staff
        </a>
        <a className="underline-offset-4 hover:underline" href="/login">
          Administrator
        </a>
      </nav>
    </div>
  ) : null;
}
