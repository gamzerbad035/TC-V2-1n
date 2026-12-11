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
    <div className="min-h-screen bg-muted/35 [&_select]:rounded-md [&_select]:border [&_select]:bg-background [&_select]:p-2 [&_summary]:cursor-pointer">
      {user && (
        <nav className="flex justify-end gap-3 border-b px-6 py-2 text-sm print:hidden">
          <strong className="mr-auto">CoovantaOS · Business POS</strong>
          <span className="hidden sm:inline">{user.email}</span>
          <BusinessSignOut />
        </nav>
      )}
      {children}
    </div>
  );
}
