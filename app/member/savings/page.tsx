"use client";
import WorkspaceLink from "@/components/shared/navigation-link";
import { MemberSavings } from "@/components/member/member-savings";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { MemberNav } from "@/components/member/member-nav";
import { MemberSavingsDashboard } from "@/components/member/member-savings-dashboard";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";

export default function MemberSavingsPage() {
  const router = useRouter();
  const [tab, setTab] = useState("programmes");
  const [initialProgramId, setInitialProgramId] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [member, setMember] = useState<any>(null);
  const [organization, setOrganization] = useState<any>(null);
  const [walletBalance, setWalletBalance] = useState(0);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("tab") === "personal") setTab("personal");
    if (params.get("tab") === "programmes" || params.get("programme"))
      setTab("programmes");
    setInitialProgramId(params.get("programme") || "");
    fetchMemberData();
  }, []);

  const fetchMemberData = async () => {
    setLoadError(false);
    try {
      const res = await fetch("/api/member/wallet", { credentials: "include" });

      if (res.status === 401) {
        router.push("/member/login");
        return;
      }

      if (!res.ok) throw Error("Wallet unavailable");
      const data = await res.json();
      setMember(data.member);
      setOrganization(data.organization);
      const balance = Number(data.wallet?.balance);
      if (
        !data.member ||
        !data.organization ||
        !data.wallet ||
        !Number.isFinite(balance)
      )
        throw Error("Wallet unavailable");
      setWalletBalance(balance);
    } catch (error) {
      console.error("Error fetching member data:", error);
      setLoadError(true);
      toast.error("Failed to load member data");
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background">
        <div className="container mx-auto px-4 py-8">
          <Skeleton className="h-8 w-48 mb-8" />
          <Skeleton className="h-64" />
        </div>
      </div>
    );
  }

  if (!member)
    return (
      <main className="mx-auto max-w-md p-8">
        <h1 className="text-xl font-semibold">Savings could not be loaded</h1>
        <p className="mt-3 text-sm text-slate-500">
          Refresh your account information to continue.
        </p>
        <button
          onClick={fetchMemberData}
          className="mt-4 rounded-lg bg-teal-900 px-4 py-2 text-white"
        >
          Try again
        </button>
      </main>
    );

  return (
    <div className="min-h-screen bg-background">
      <MemberNav member={member} organization={organization} />
      <main data-savings-flow="" className="container mx-auto px-4 py-6">
        <div className="mb-6">
          <h1 className="text-2xl font-bold md:text-3xl">My savings</h1>
          <p className="text-muted-foreground">
            Save towards personal goals or contribute to cooperative programmes
          </p>
          <WorkspaceLink
            className="mt-2 inline-flex text-sm font-medium text-blue-700"
            href="/member/wallet"
          >
            View wallet activity →
          </WorkspaceLink>
        </div>
        {loadError && (
          <p role="alert" className="mb-4 text-sm text-amber-800">
            Wallet information could not be refreshed. Retry before making a
            contribution.
            <button className="ml-3 underline" onClick={fetchMemberData}>
              Refresh wallet
            </button>
          </p>
        )}
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="mb-5 grid h-11 w-full max-w-sm grid-cols-2">
            <TabsTrigger value="programmes">Cooperative</TabsTrigger>
            <TabsTrigger value="personal">Personal goals</TabsTrigger>
          </TabsList>
          <TabsContent value="personal">
            <MemberSavings
              walletAvailable={!loadError}
              walletBalance={walletBalance}
              onWalletUpdate={fetchMemberData}
            />
          </TabsContent>
          <TabsContent value="programmes">
            <MemberSavingsDashboard
              initialProgramId={initialProgramId}
              walletAvailable={!loadError}
              onWalletUpdate={fetchMemberData}
              memberId={member.id}
              organizationId={organization.id}
              walletBalance={walletBalance}
              memberBankDetails={{
                bank_account_number: member.bank_account_number,
                bank_account_name: member.bank_account_name,
                bank_code: member.bank_code,
                bank_name: member.bank_name,
              }}
            />
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}
