import Image from "next/image"
import { cn } from "@/lib/utils"

export function Logo({ className, tone = "default" }: { className?: string; tone?: "default" | "light" }) {
  const light = tone === "light"
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <span className="relative block h-9 w-14 shrink-0 overflow-hidden">
        <Image
          src="/coovantaos-logo.png"
          alt=""
          fill
          sizes="56px"
          className={cn("object-cover object-top", light && "brightness-0 invert")}
          priority
        />
      </span>
      <span
        className={cn(
          "text-lg font-semibold tracking-tight",
          light ? "text-primary-foreground" : "text-primary",
        )}
      >
        CoovantaOS
      </span>
    </span>
  )
}
