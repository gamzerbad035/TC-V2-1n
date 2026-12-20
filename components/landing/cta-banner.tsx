import Link from "@/components/shared/navigation-link";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";

export function CtaBanner({ accountUrl }: { accountUrl?: string } = {}) {
  return (
    <section className="px-4 py-20 sm:px-6 lg:px-8 lg:py-24">
      <div className="mx-auto max-w-7xl rounded-3xl bg-[#062363] px-6 py-14 text-center text-primary-foreground sm:px-12 lg:py-20">
        <h2 className="mx-auto max-w-2xl text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
          {accountUrl
            ? "Return to your workspace"
            : "Bring your cooperative online"}
        </h2>
        <p className="mx-auto mt-4 max-w-xl text-pretty text-base leading-relaxed text-primary-foreground/75 sm:text-lg">
          {accountUrl
            ? "Continue managing your records in CoovantaOS."
            : "Start a free trial or speak with our team about moving your current records into CoovantaOS."}
        </p>
        <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Button
            asChild
            size="lg"
            className="h-12 w-full sm:w-auto bg-white px-6 text-base text-[#062363] hover:bg-sky-50"
          >
            <Link href={accountUrl || "/auth/register-org?plan=trial"}>
              {accountUrl ? "Open account" : "Start free trial"}
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </Button>
          <Button
            asChild
            size="lg"
            variant="outline"
            className="h-12 w-full sm:w-auto border-primary-foreground/30 bg-transparent px-6 text-base text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground"
          >
            <Link href="/contact">Talk to our team</Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
