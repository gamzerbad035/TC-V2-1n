import { LoginSessionGate } from "@/components/auth/login-session-gate";
import {siteMode} from "@/lib/site-controls"
import {PublicMode} from "@/components/landing/public-mode"
export default async function Layout({ children }: { children: React.ReactNode }) {
  return <LoginSessionGate portal="cooperative"><PublicMode mode={await siteMode()}>{children}</PublicMode></LoginSessionGate>;
}
