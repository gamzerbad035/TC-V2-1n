import type { ReactNode } from "react";
export default function Layout({ children }: { children: ReactNode }) {
  return <div className="cooperative-console">{children}</div>;
}
