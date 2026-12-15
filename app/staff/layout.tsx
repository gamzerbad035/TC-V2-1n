import { AppLoading } from "@/components/shared/page-loading";
import type React from "react"
import { Suspense } from "react"

export default function StaffLayout({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<AppLoading />}>{children}</Suspense>
}
