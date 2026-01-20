"use client"

import { useEffect, useState } from "react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Wifi, WifiOff, RefreshCw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { syncOfflineData } from "@/lib/utils/offline-storage"

export function OfflineIndicator() {
  const [isOnline, setIsOnline] = useState(true)
  const [showAlert, setShowAlert] = useState(false)
  const [isSyncing, setIsSyncing] = useState(false)
  const [pendingCount, setPendingCount] = useState(0)

  useEffect(() => {
    const handleOnline = async () => {
      setIsOnline(true)
      setShowAlert(true)

      console.log("[v0] Connection restored, syncing offline data...")
      setIsSyncing(true)

      try {
        await syncOfflineData()
        setPendingCount(0)
        console.log("[v0] Offline data synced successfully")
      } catch (error) {
        console.error("[v0] Sync failed:", error)
      } finally {
        setIsSyncing(false)
        setTimeout(() => setShowAlert(false), 8000)
      }
    }

    const handleOffline = () => {
      setIsOnline(false)
      setShowAlert(true)
      console.log("[v0] Connection lost, entering offline mode")
    }

    setIsOnline(navigator.onLine)

    window.addEventListener("online", handleOnline)
    window.addEventListener("offline", handleOffline)

    const checkPending = async () => {
      try {
        const { getAllOfflineData } = await import("@/lib/utils/offline-storage")
        const data = await getAllOfflineData()
        setPendingCount(data.length)
      } catch (error) {
        console.error("[v0] Failed to check pending data:", error)
      }
    }

    checkPending()
    const interval = setInterval(checkPending, 30000) // Check every 30 seconds

    return () => {
      window.removeEventListener("online", handleOnline)
      window.removeEventListener("offline", handleOffline)
      clearInterval(interval)
    }
  }, [])

  const handleManualSync = async () => {
    if (!isOnline) return

    setIsSyncing(true)
    try {
      await syncOfflineData()
      setPendingCount(0)
      console.log("[v0] Manual sync completed")
    } catch (error) {
      console.error("[v0] Manual sync failed:", error)
    } finally {
      setIsSyncing(false)
    }
  }

  if (!showAlert && pendingCount === 0) return null

  return (
    <div className="fixed bottom-4 right-4 z-50 max-w-md animate-slide-up">
      <Alert
        variant={isOnline ? "default" : "destructive"}
        className={isOnline ? "border-[#000080]/20 bg-[#000080]/5" : ""}
      >
        <div className="flex items-start gap-3">
          <div className="mt-0.5">
            {isOnline ? <Wifi className="h-5 w-5 text-[#000080]" /> : <WifiOff className="h-5 w-5" />}
          </div>
          <div className="flex-1">
            <AlertTitle className="mb-1">{isOnline ? "Back Online" : "You're Offline"}</AlertTitle>
            <AlertDescription className="text-sm">
              {isOnline ? (
                <>
                  {isSyncing ? (
                    <span className="flex items-center gap-2">
                      <RefreshCw className="h-3 w-3 animate-spin" />
                      Syncing your changes...
                    </span>
                  ) : pendingCount > 0 ? (
                    <>
                      {pendingCount} change{pendingCount !== 1 ? "s" : ""} pending sync.
                    </>
                  ) : (
                    "All your data is synced!"
                  )}
                </>
              ) : (
                <>
                  TrustCoop works offline. Your changes will sync automatically when you reconnect.
                  {pendingCount > 0 && (
                    <span className="block mt-1 font-medium">
                      {pendingCount} change{pendingCount !== 1 ? "s" : ""} waiting to sync
                    </span>
                  )}
                </>
              )}
            </AlertDescription>
            {isOnline && pendingCount > 0 && !isSyncing && (
              <Button
                size="sm"
                variant="outline"
                onClick={handleManualSync}
                className="mt-2 h-7 text-xs bg-[#000080] text-white hover:bg-[#000066] border-none"
              >
                <RefreshCw className="mr-1 h-3 w-3" />
                Sync Now
              </Button>
            )}
          </div>
        </div>
      </Alert>
    </div>
  )
}
