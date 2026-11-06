import { portalMiddleware } from "@/lib/portal-middleware"
import type { NextRequest } from "next/server"

export async function middleware(request: NextRequest) {
  return await portalMiddleware(request)
}

export const config = {
  runtime: "nodejs",
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
}

