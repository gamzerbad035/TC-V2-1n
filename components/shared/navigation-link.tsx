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
      className="navigation-feedback pointer-events-none fixed inset-0 z-[100]"
      role="status"
      aria-live="polite"
      aria-label="Loading page"
    >
      <div
        className="absolute inset-x-0 top-0 h-0.5 overflow-hidden bg-primary/15"
        aria-hidden="true"
      >
        <div className="navigation-progress h-full w-1/3 bg-primary" />
      </div>
      <div className="absolute bottom-5 right-5 flex items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 text-sm text-foreground shadow-lg">
        <span
          aria-hidden="true"
          className="size-4 rounded-full border-2 border-primary/20 border-t-primary motion-safe:animate-spin"
        />
        Loading page
      </div>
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
    <NextLink {...props} href={typeof props.href === "string" ? href(props.href) : props.href} ref={ref}>
      {children}
      <NavigationFeedback />
    </NextLink>
  );
});
export default NavigationLink;
