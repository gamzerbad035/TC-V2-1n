"use client";
import NextLink from "next/link";
import { forwardRef, type ComponentPropsWithoutRef } from "react";
import { usePortalHost } from "@/components/auth/portal-host";
import { MAIN_HOST, portalHref, trustedHostname } from "@/lib/portal-domains";
const PortalLink = forwardRef<
  HTMLAnchorElement,
  ComponentPropsWithoutRef<typeof NextLink>
>(function PortalLink({ href, ...props }, ref) {
  const host = usePortalHost();
  const target =
    typeof href === "string" && trustedHostname(host)
      ? href === "/"
        ? "https://" + MAIN_HOST
        : portalHref(href, "https://" + host)
      : href;
  return <NextLink {...props} href={target} ref={ref} />;
});
export default PortalLink;
