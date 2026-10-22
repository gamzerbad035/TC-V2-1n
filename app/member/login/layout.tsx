import { LoginSessionGate } from "@/components/auth/login-session-gate";
export default function Layout({ children }: { children: React.ReactNode }) {
  return <LoginSessionGate portal="member">{children}</LoginSessionGate>;
}
