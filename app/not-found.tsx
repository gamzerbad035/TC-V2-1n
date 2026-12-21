import { ArrowLeft, FileQuestion } from "lucide-react";
import { Logo } from "@/components/landing/logo";
import { BASE_DOMAIN } from "@/lib/cooperative-domain-policy";

const home = "https://" + BASE_DOMAIN;

export default function NotFound() {
  return (
    <main className="grid min-h-svh place-content-center justify-items-center bg-gradient-to-b from-blue-50 to-slate-50 px-4 py-12 text-center">
      <a href={home} aria-label="CoovantaOS home">
        <Logo />
      </a>
      <section className="mx-auto mt-7 max-w-lg rounded-3xl border border-blue-100 bg-white px-6 py-9 shadow-xl shadow-blue-950/5 sm:p-12">
        <div className="mx-auto mb-6 grid size-16 -rotate-6 place-items-center rounded-2xl border border-blue-100 bg-blue-50 text-blue-700">
          <FileQuestion className="size-8 rotate-6" aria-hidden />
        </div>
        <h1 className="text-3xl font-semibold tracking-tight text-[#092353]">
          Page not found
        </h1>
        <p className="mt-4 text-sm leading-6 text-slate-600 sm:text-base">
          This link may be out of date. Check the address or return to your home
          page to continue.
        </p>
        <a
          href="/"
          className="mt-7 flex min-h-12 items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 font-medium text-white hover:bg-blue-800"
        >
          <ArrowLeft className="size-4" aria-hidden /> Go home
        </a>
        <a
          href={home + "/find-cooperative"}
          className="mt-5 inline-block text-sm font-medium text-blue-700 hover:underline"
        >
          Find your cooperative
        </a>
      </section>
      <a
        href={home + "/contact"}
        className="mt-6 text-sm text-slate-600 hover:underline"
      >
        Contact support
      </a>
    </main>
  );
}
