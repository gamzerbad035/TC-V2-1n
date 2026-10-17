import Image from "next/image"
import { cn } from "@/lib/utils"

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <span className="relative block h-9 w-14 shrink-0 overflow-hidden">
        <Image
          src="/trustcoop-logo.png"
          alt=""
          fill
          sizes="56px"
          className="object-cover object-top"
          priority
        />
      </span>
      <span className="text-lg font-semibold tracking-tight text-primary">TrustCoop</span>
    </span>
  )
}
