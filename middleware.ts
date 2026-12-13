import { portalMiddleware } from "@/lib/portal-middleware"
import type { NextRequest } from "next/server"

export async function middleware(request: NextRequest) {
  // Let previously installed offline clients retire even on deactivated hosts.
  // Returning a 404 for the script can leave the old cache-first worker running.
  if (request.method === "GET" && request.nextUrl.pathname === "/business-terminal/sw.js") {
    return new Response(
      `self.addEventListener("install", event => event.waitUntil(self.skipWaiting()));
       self.addEventListener("activate", event => event.waitUntil((async () => {
         await caches.delete("coovanta-offline-till-v1");
         await self.registration.unregister();
       })()));`,
      { headers: { "Content-Type": "application/javascript", "Cache-Control": "no-store" } },
    )
  }
  return await portalMiddleware(request)
}

export const config = {
  runtime: "nodejs",
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
}

