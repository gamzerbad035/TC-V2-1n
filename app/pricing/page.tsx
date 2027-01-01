import { redirect } from "next/navigation";
import { siteMode } from "@/lib/site-controls";
export const dynamic = "force-dynamic";
export default async function PricingPage() {
  if ((await siteMode()) !== "open") redirect("/");
  redirect("/#pricing");
}
