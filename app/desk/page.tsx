import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { staffHost } from "@/lib/desk/host";
import { Desk } from "@/components/desk/desk";
export const metadata = {
  title: "Support desk · CoovantaOS",
  robots: { index: false, follow: false },
};
export default async function Page() {
  if (!staffHost((await headers()).get("host") || "")) notFound();
  return <Desk />;
}
