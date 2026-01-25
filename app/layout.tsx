import type React from "react"
import type { Metadata } from "next"
import { Geist, Geist_Mono } from "next/font/google"
import { Analytics } from "@vercel/analytics/next"
import "./globals.css"
import { OfflineIndicator } from "@/components/offline-indicator"
import { PWAInstallPrompt } from "@/components/pwa-install-prompt"
import { Toaster } from "@/components/ui/toaster"
import Script from "next/script"

const _geist = Geist({ subsets: ["latin"] })
const _geistMono = Geist_Mono({ subsets: ["latin"] })

export const metadata: Metadata = {
  title: "TrustCoop - Cooperative Management System",
  description: "Digital cooperative management for Nigerian staff multipurpose cooperative societies",
  generator: "v0.app",
  manifest: "/manifest.json",
  themeColor: "#1a0c5b",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "TrustCoop",
  },
  icons: {
    icon: [
      {
        url: "/trustcoop-logo.png",
        sizes: "any",
      },
    ],
    shortcut: "/trustcoop-logo.png",
    apple: "/trustcoop-logo.png",
  },
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en">
      <body className={`font-sans antialiased`}>
        {children}
        <OfflineIndicator />
        <PWAInstallPrompt />
        <Toaster />
        <Analytics />
        <Script id="register-sw" strategy="afterInteractive">
          {`
            if ('serviceWorker' in navigator) {
              window.addEventListener('load', function() {
                navigator.serviceWorker.register('/service-worker.js').then(
                  function(registration) {
                    console.log('[v0] ServiceWorker registered:', registration.scope);
                  },
                  function(err) {
                    console.log('[v0] ServiceWorker registration failed:', err);
                  }
                );
              });
            }
          `}
        </Script>
      </body>
    </html>
  )
}
