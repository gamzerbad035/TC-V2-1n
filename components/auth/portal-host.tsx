"use client";
import { createContext, useContext, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { applicationPathname, portalHref } from "@/lib/portal-domains";
const PortalHost = createContext("");
export function PortalHostProvider({
  host,
  children,
}: {
  host: string;
  children: ReactNode;
}) {
  return <PortalHost.Provider value={host}>{children}</PortalHost.Provider>;
}
export function useApplicationPathname() {
  return applicationPathname(useContext(PortalHost), usePathname());
}
export function usePortalHref() {
  const host = useContext(PortalHost);
  return (href: string) => (host ? portalHref(href, "https://" + host) : href);
}
export function usePortalHost() {
  return useContext(PortalHost);
}
