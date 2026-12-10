import Image from "next/image"
import { cn } from "@/lib/utils"

export function Logo({ className, tone = "default" }: { className?: string; tone?: "default" | "light" }) {
  const light = tone === "light"
  return (
    <span className={cn("flex items-center gap-2", className)}>
      <Image
        src="/coovantaos-mark.png"
        alt=""
        width={36}
        height={36}
        className={cn("h-9 w-9 shrink-0", light && "brightness-0 invert")}
        priority
      />
      <span className="font-heading text-xl font-bold leading-none tracking-tight">
        <span className={light ? "text-primary-foreground" : "text-foreground"}>Coovanta</span>
        <span className={light ? "text-primary-foreground/80" : "text-primary"}>OS</span>
      </span>
    </span>
  )
}
