"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Download, X } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function PWAInstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [showPrompt, setShowPrompt] = useState(false);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);

      const dismissed = localStorage.getItem("trustcoop-pwa-dismissed");
      if (!dismissed) {
        setShowPrompt(true);
      }
    };

    window.addEventListener("beforeinstallprompt", handler);

    return () => {
      window.removeEventListener("beforeinstallprompt", handler);
    };
  }, []);

  const handleInstall = async () => {
    if (!deferredPrompt) return;

    try {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;

      if (outcome === "accepted") {
        console.log("[v0] CoovantaOS PWA installed successfully");
        localStorage.removeItem("trustcoop-pwa-dismissed");
      } else {
        console.log("[v0] CoovantaOS PWA installation dismissed");
      }
    } catch (error) {
      console.error("[v0] PWA installation error:", error);
    }

    setDeferredPrompt(null);
    setShowPrompt(false);
  };

  const handleDismiss = () => {
    const dismissDate = new Date();
    dismissDate.setDate(dismissDate.getDate() + 7);
    localStorage.setItem("trustcoop-pwa-dismissed", dismissDate.toISOString());

    setShowPrompt(false);
    setDeferredPrompt(null);
  };

  if (!showPrompt) return null;

  return (
    <div data-install-prompt="" className="fixed bottom-4 left-4 z-50 max-w-sm animate-slide-up">
      <Card className="border-[#0055E7]/20 shadow-lg">
        <CardHeader className="pb-3">
          <div className="flex items-start justify-between">
            <CardTitle className="text-base text-[#0055E7]">
              Install CoovantaOS
            </CardTitle>
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6 hover:bg-[#0055E7]/10"
              onClick={handleDismiss}
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
          <CardDescription className="text-sm">
            Install CoovantaOS for quick access from your home screen
          </CardDescription>
        </CardHeader>
        <CardContent className="flex gap-2">
          <Button
            onClick={handleInstall}
            size="sm"
            className="flex-1 bg-[#0055E7] hover:bg-[#0044B8] text-white"
          >
            <Download className="mr-2 h-4 w-4" />
            Install App
          </Button>
          <Button
            onClick={handleDismiss}
            variant="outline"
            size="sm"
            className="bg-transparent border-[#0055E7]/20"
          >
            Later
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
