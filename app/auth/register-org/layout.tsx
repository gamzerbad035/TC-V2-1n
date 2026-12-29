import { siteMode } from "@/lib/site-controls";
import { redirect } from "next/navigation";
import { LoginSessionGate } from "@/components/auth/login-session-gate";
export const dynamic = "force-dynamic";

export default async function Layout({ children }: { children: React.ReactNode }) {
  if ((await siteMode()) !== "open") redirect("/");
  return <LoginSessionGate>{children}</LoginSessionGate>;
}
