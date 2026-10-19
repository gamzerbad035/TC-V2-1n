import { requirePlatformActor } from "@/lib/console/page-access";
import { CreateCooperativeForm } from "@/components/owner/create-cooperative-form";
import { OwnerNav } from "@/components/owner/owner-nav";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export const dynamic = "force-dynamic";

export default async function CreateCooperativePage() {
  const { user } = await requirePlatformActor();

  return (
    <div className="min-h-screen bg-background">
      <OwnerNav user={user} />

      <main className="container mx-auto p-6 max-w-3xl">
        <Card>
          <CardHeader>
            <CardTitle>Create New Cooperative</CardTitle>
            <CardDescription>
              Add a new cooperative society to the system. A unique Cooperative
              ID will be generated and sent to their email.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <CreateCooperativeForm />
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
