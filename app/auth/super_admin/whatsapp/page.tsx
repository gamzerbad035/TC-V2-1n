import { requirePlatformActor } from "@/lib/console/page-access";
import { OwnerNav } from "@/components/owner/owner-nav";
import { WhatsAppInbox } from "@/components/owner/whatsapp-inbox";

export default async function Page() {
  const { user } = await requirePlatformActor();
  return (
    <div className="min-h-screen bg-slate-50">
      <OwnerNav user={user} />
      <main className="mx-auto">
        <WhatsAppInbox />
      </main>
    </div>
  );
}
