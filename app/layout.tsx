import {staffSubscriptionActive} from "@/lib/staff-permissions"
import { Suspense } from "react";
import { AppLoading } from "@/components/shared/page-loading";
import { BackToTop } from "@/components/shared/back-to-top";
import { staffHost } from "@/lib/desk/host";
import { tenantSubdomain } from "@/lib/cooperative-domain-policy";
import { resolveHostTenant } from "@/lib/tenant-host";
import { headers } from "next/headers";
import { PortalHostProvider } from "@/components/auth/portal-host";
import { SessionTimeout } from "@/components/auth/session-timeout";
import { SupportLauncher } from "@/components/support/live-support";
import { AuthFeedback } from "@/components/auth/auth-feedback";
import type React from "react";
import type { Metadata, Viewport } from "next";
import { Poppins } from "next/font/google";
import "./globals.css";

const poppins = Poppins({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-poppins",
});
import { PWAInstallPrompt } from "@/components/pwa-install-prompt";
import { Toaster } from "sonner";

export const metadata: Metadata = {
  title: "CoovantaOS - Cooperative Management System",
  description:
    "Manage cooperative membership, savings, loans and payments in one place with CoovantaOS.",
  generator: "v0.app",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "CoovantaOS",
  },
  icons: {
    icon: [
      {
        url: "/icon.png",
        sizes: "any",
      },
    ],
    shortcut: "/icon.png",
    apple: "/apple-icon.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#062363",
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const host = ((await headers()).get("host") || "").toLowerCase();
  if (staffHost(host))
    return (
      <html lang="en">
        <body
          id="page-start"
          tabIndex={-1}
          className={`${poppins.variable} font-sans antialiased`}
        >
          <BackToTop />
          <Toaster position="top-right" richColors />
          <Suspense fallback={<AppLoading />}>{children}</Suspense>
        </body>
      </html>
    );
  const tenant = tenantSubdomain(host) ? await resolveHostTenant(host) : null;
  return (
    <html lang="en">
      <body
        id="page-start"
        tabIndex={-1}
        className={`${poppins.variable} font-sans antialiased`}
      >
        <PortalHostProvider
          host={host}
          cooperative={
            tenant
              ? {
                  name: tenant.name,
                  cooperativeId: tenant.cooperative_id,
                  registrationId: tenant.member_registration_id,advanced:staffSubscriptionActive(tenant),
                }
              : undefined
          }
        >
          <Toaster position="top-right" richColors closeButton />
          <AuthFeedback />
          <SessionTimeout />
          <SupportLauncher />
          <BackToTop />
          <Suspense fallback={<AppLoading />}>{children}</Suspense>
          <PWAInstallPrompt />
        </PortalHostProvider>
      </body>
    </html>
  );
}
