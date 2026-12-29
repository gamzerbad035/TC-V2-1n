import {redirect} from "next/navigation";
import {staffOwner} from "@/lib/staff-owner";
import {hasPremium} from "@/lib/premium";
import {CooperativeNav} from "@/components/cooperative/cooperative-nav";
import {PremiumTools} from "@/components/cooperative/premium-tools";
import Link from "@/components/shared/navigation-link";

export const dynamic="force-dynamic";
export default async function Page(){
  const actor=await staffOwner();
  if(!actor)redirect("/auth/login");
  return <div className="min-h-screen bg-slate-50">
    <CooperativeNav organization={actor.organization}/>
    <main className="mx-auto max-w-7xl px-4 py-8 text-slate-900 sm:px-8">
      <p className="text-xs font-semibold uppercase tracking-widest text-teal-700">Administration</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[#10295d]">Premium tools</h1>
      <p className="mt-2 text-sm text-slate-600">{actor.organization.name}</p>
      {hasPremium(actor.organization)?<PremiumTools name={actor.organization.name}/>:
        <section className="mt-6 rounded-2xl border bg-white p-6">
          <h2 className="font-semibold">Premium subscription required</h2>
          <p className="my-3 text-sm">Manage branches, personalise your portals, prepare reports and connect a read-only integration.</p>
          <Link href="/auth/cooperative/subscription" className="font-medium text-blue-700">Compare plans →</Link>
        </section>}
    </main>
  </div>
}