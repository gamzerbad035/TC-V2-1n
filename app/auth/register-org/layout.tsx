import { beforePublicLaunch } from "@/lib/public-launch";
import { redirect } from "next/navigation";
import { LoginSessionGate } from "@/components/auth/login-session-gate";
export const dynamic = "force-dynamic";

export default function Layout({ children }: { children: React.ReactNode }) {
  if (beforePublicLaunch(process.env.VERCEL_ENV, Date.now())) redirect("/");
  return <LoginSessionGate>{children}</LoginSessionGate>;
}
