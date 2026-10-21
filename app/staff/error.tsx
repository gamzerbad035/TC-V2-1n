"use client";
import Link from "next/link";
import { Button } from "@/components/ui/button";
export default function StaffError({ reset }: { reset: () => void }) {
  return (
    <main className="mx-auto max-w-lg p-8">
      <h1 className="text-2xl font-semibold">
        Your staff workspace is temporarily unavailable
      </h1>
      <p className="mt-3 text-slate-500">
        Please retry. If your access has changed, sign in again or contact your
        cooperative owner.
      </p>
      <div className="mt-5 flex gap-3">
        <Button onClick={reset}>Try again</Button>
        <Button asChild variant="outline">
          <Link href="/staff/login">Staff sign-in</Link>
        </Button>
      </div>
    </main>
  );
}
