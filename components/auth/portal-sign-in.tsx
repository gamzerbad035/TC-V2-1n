import { Logo } from "@/components/landing/logo";
import { PublicHelp } from "@/components/support/public-help";
import { CooperativePortalIdentity } from "./portal-host";
import { ArrowLeft } from "lucide-react";

export function AuthLayout({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  badge?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-dvh bg-[radial-gradient(ellipse_at_top,#e0edff,transparent_65%)] bg-slate-50 text-slate-950">
      <header className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-4 sm:px-8">
        <Logo />
        <a
          href="https://coovantaos.com.ng/"
          className="flex items-center gap-1 text-sm font-medium text-slate-700 hover:text-blue-700"
        >
          <ArrowLeft size={16} /> Home
        </a>
      </header>
      <main className="mx-auto max-w-[500px] px-3 pb-8 sm:pt-4">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xl shadow-blue-950/5 sm:p-8 [&_details]:!border-slate-200 [&_details]:!text-slate-700 [&_input]:!border-slate-300 [&_input]:!bg-white [&_input]:!text-slate-950 [&_input]:placeholder:!text-slate-500 [&_input:read-only]:!bg-slate-50">
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          <p className="mb-5 mt-1 text-sm text-slate-600">{subtitle}</p>
          <CooperativePortalIdentity />
          {children}
        </section>
        <div className="mt-4 flex justify-center">
          <PublicHelp inline />
        </div>
      </main>
    </div>
  );
}
