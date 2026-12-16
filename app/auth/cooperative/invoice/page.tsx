import { PlatformContact } from "@/components/landing/platform-contact";
import { notFound, redirect } from "next/navigation";
import { cooperativeActor } from "@/lib/console/server";
import { createAdminClient } from "@/lib/supabase/server";
import {
  SUBSCRIPTION_PLANS,
  type SubscriptionPlan,
} from "@/lib/utils/subscription";
import { money } from "@/lib/engagement";
import { Logo } from "@/components/landing/logo";
import { PrintInvoice } from "./print";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ id: string }>;
}) {
  const a = await cooperativeActor();
  if (!a) redirect("/auth/login");
  const { id } = await searchParams;
  const { data: i } = await createAdminClient()
    .from("cooperative_subscription_invoices")
    .select(
      "target_plan,amount_kobo,original_amount_kobo,status,mode,reference,created_at,paid_at",
    )
    .eq("organization_id", a.organizationId)
    .eq("id", id)
    .maybeSingle();
  if (!i) notFound();
  const paid =
    i.mode === "live" && ["completed", "scheduled"].includes(i.status);
  return (
    <article className="mx-auto my-12 max-w-2xl space-y-6 rounded-xl border bg-white p-8 text-slate-900 print:border-0">
      <Logo />
      <h1 className="text-2xl font-semibold">
        {i.mode === "test"
          ? "Test invoice · No live payment"
          : paid
            ? "Paid invoice"
            : "Subscription invoice"}
      </h1>
      <p>{a.organization.name}</p>
      <p className="break-all text-sm">
        {i.reference}
        <br />
        {new Date(i.created_at).toLocaleDateString("en-GB")} ·{" "}
        {i.status.replaceAll("_", " ")}
      </p>
      <p className="flex justify-between gap-2 border-t pt-5">
        {SUBSCRIPTION_PLANS[i.target_plan as SubscriptionPlan].name}
        <span>{money(i.original_amount_kobo || i.amount_kobo)}</span>
      </p>
      {i.original_amount_kobo && (
        <p className="flex justify-between">
          Discount <span>−{money(i.original_amount_kobo - i.amount_kobo)}</span>
        </p>
      )}
      <p className="flex justify-between border-t pt-5 font-semibold">
        Total <span>{money(i.amount_kobo)}</span>
      </p>
      <footer className="border-t pt-4 text-sm">
        <p className="mb-1 font-semibold">CoovantaOS</p>
        <PlatformContact />
      </footer>
      <PrintInvoice />
    </article>
  );
}
