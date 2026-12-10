import type { ReactNode } from "react";
import { createClient } from "@/lib/supabase/server";
import { BusinessSignOut } from "@/components/business/access";
export default async function BusinessLayout({
  children,
}: {
  children: ReactNode;
}) {
  const {
    data: { user },
  } = await (await createClient()).auth.getUser();
  return (
    <>
      {user && (
        <nav className="flex justify-end gap-3 border-b px-6 py-2 text-sm print:hidden">
          <span>{user.email}</span>
          <BusinessSignOut />
        </nav>
      )}
      {children}
    </>
  );
}
