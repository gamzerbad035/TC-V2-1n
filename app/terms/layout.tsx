import { siteMode } from "@/lib/site-controls";
import { PublicMode } from "@/components/landing/public-mode";
export const dynamic = "force-dynamic";
export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <PublicMode mode={await siteMode()}>{children}</PublicMode>;
}
