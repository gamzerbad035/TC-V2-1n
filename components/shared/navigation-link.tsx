"use client";
import { usePortalHref } from "@/components/auth/portal-host";
import NextLink, { useLinkStatus } from "next/link";
import { forwardRef, type ComponentPropsWithoutRef } from "react";
import { createPortal } from "react-dom";

export function NavigationFeedback() {
  const { pending } = useLinkStatus();
  if (!pending || typeof document === "undefined") return null;
  return createPortal(
    <div
      className="navigation-feedback pointer-events-none fixed inset-x-0 top-0 z-[100] h-[3px] overflow-hidden bg-primary/10"
      role="status"
      aria-live="polite"
      aria-label="Loading page"
    >
      <div aria-hidden="true" className="navigation-progress h-full w-1/3" />
    </div>,
    document.body,
  );
}

const NavigationLink = forwardRef<
  HTMLAnchorElement,
  ComponentPropsWithoutRef<typeof NextLink>
>(function NavigationLink({ children, ...props }, ref) {
  const href = usePortalHref();
  return (
    <NextLink
      {...props}
      href={typeof props.href === "string" ? href(props.href) : props.href}
      ref={ref}
    >
      {children}
      <NavigationFeedback />
    </NextLink>
  );
});
export default NavigationLink;
