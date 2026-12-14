import { notFound } from "next/navigation";
import { requirePlatformHost } from "@/lib/tenant-host";
import { LoginSessionGate } from "@/components/auth/login-session-gate";
export default async function Layout({ children }: { children: React.ReactNode }) {
  try {
    await requirePlatformHost();
  } catch {
    notFound();
  }
  return <LoginSessionGate portal="platform">{children}</LoginSessionGate>;
}
