"use client";
import { createContext, useContext, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { applicationPathname, portalHref } from "@/lib/portal-domains";
type CooperativePortal = {
  name: string;
  cooperativeId: string;
  registrationId?: string; advanced?:boolean;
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
    <div className="mb-5 flex items-center gap-3 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-left">
      <span
        aria-hidden
        className="grid size-10 shrink-0 place-items-center rounded-lg bg-blue-700 font-semibold text-white"
      >
        {cooperative.name.trim().slice(0, 1).toUpperCase()}
      </span>
      <div className="min-w-0">
        <p className="text-[11px] font-semibold uppercase tracking-widest text-blue-700">
          Cooperative
        </p>
        <p className="break-words text-sm font-semibold text-slate-950">
          {cooperative.name}
        </p>
      </div>
    </div>
  ) : null;
}
