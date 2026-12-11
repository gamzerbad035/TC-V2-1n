import { tenantSubdomain } from "@/lib/cooperative-domain-policy";
import { resolveHostTenant } from "@/lib/tenant-host";
import { headers } from "next/headers";
import { PortalHostProvider } from "@/components/auth/portal-host";
import { SessionTimeout } from "@/components/auth/session-timeout";
import { SupportLauncher } from "@/components/support/live-support";
import { AuthFeedback } from "@/components/auth/auth-feedback";
import type React from "react";
import type { Metadata, Viewport } from "next";
import { Analytics } from "@vercel/analytics/next";
import { Montserrat, Poppins } from "next/font/google";
import "./globals.css";

const montserrat = Montserrat({ subsets: ["latin"], variable: "--font-montserrat" });
const poppins = Poppins({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-poppins" });
import { PWAInstallPrompt } from "@/components/pwa-install-prompt";
import { Toaster } from "sonner";

export const metadata: Metadata = {
  title: "CoovantaOS | Cooperative Management and Business POS",
  description:
    "CoovantaOS: Manage, Operate, Grow. Your business and cooperative partner.",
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
  const tenant = tenantSubdomain(host) ? await resolveHostTenant(host) : null;
  return (
    <html lang="en">
      <body className={`${montserrat.variable} ${poppins.variable} font-sans antialiased`}>
        <PortalHostProvider
          host={host}
          cooperative={
            tenant && tenant.kind !== "business"
              ? {
                  name: tenant.name,
                  cooperativeId: tenant.cooperative_id,
                  registrationId: tenant.member_registration_id,
                }
              : undefined
          }
        >
          <Toaster position="top-right" richColors closeButton />
          <AuthFeedback />
          <SessionTimeout />
          <SupportLauncher />
          {children}
          <PWAInstallPrompt />
          <Analytics />
        </PortalHostProvider>
      </body>
    </html>
  );
}
