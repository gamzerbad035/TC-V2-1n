import type React from "react"
import type { Metadata, Viewport } from "next"
import { Geist, Geist_Mono } from "next/font/google"
import { Analytics } from "@vercel/analytics/next"
import "./globals.css"
import { PWAInstallPrompt } from "@/components/pwa-install-prompt"
import { Toaster } from "sonner"

const _geist = Geist({ subsets: ["latin"] })
const _geistMono = Geist_Mono({ subsets: ["latin"] })

export const metadata: Metadata = {
  title: "TrustCoop - Cooperative Management System",
  description: "Digital cooperative management for Nigerian staff multipurpose cooperative societies",
  generator: "v0.app",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "TrustCoop",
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
}

export const viewport: Viewport = {
  themeColor: "#1a0c5b",
  width: "device-width",
  initialScale: 1,
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en">
      <body className={`font-sans antialiased`}>
        <Toaster position="top-right" richColors closeButton />
        {children}
        <PWAInstallPrompt />
        <Analytics />
      </body>
    </html>
  )
}
