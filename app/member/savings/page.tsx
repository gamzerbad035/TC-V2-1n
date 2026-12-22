"use client";
import WorkspaceLink from "@/components/shared/navigation-link";
import { MemberSavings } from "@/components/member/member-savings";
import { memberMoney } from "@/lib/member-dashboard";

import { useEffect, useState, useRef } from "react";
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

  const [summary, setSummary] = useState<{
    personal: number | null;
    programme: number | null;
    test: boolean;
  } | null>(null);
  const generation = useRef(0);
  const [refreshing, setRefreshing] = useState(false);
  useEffect(() => {
    const readLocation = () => {
      const params = new URLSearchParams(window.location.search);
      const programme = params.get("programme") || "";
      setTab(
        programme || params.get("tab") === "explore"
          ? "explore"
          : params.get("tab") === "personal"
            ? "personal"
            : "programmes",
      );
      setInitialProgramId(programme);
    };
    readLocation();
    window.addEventListener("popstate", readLocation);
    void fetchMemberData();
    return () => {
      window.removeEventListener("popstate", readLocation);
      generation.current++;
    };
  }, []);
  function show(next: string) {
    setTab(next);
    setInitialProgramId("");
    const url = new URL(window.location.href);
    url.searchParams.set("tab", next);
    url.searchParams.delete("programme");
    window.history.replaceState(window.history.state, "", url);
  }
  const fetchMemberData = async () => {
    const n = ++generation.current;
    setRefreshing(true);
    setLoadError(false);
    try {
      const res = await fetch("/api/member/wallet", {
        credentials: "include",
        cache: "no-store",
      });

      if (res.status === 401) {
        router.push("/member/login");
        return;
      }

      if (!res.ok) throw Error("Wallet unavailable");
      const data = await res.json();
      if (n !== generation.current) return;
      const balance = Number(data.wallet?.balance);
      if (
        !data.member ||
        !data.organization ||
        data.wallet?.balance == null ||
        !Number.isFinite(balance)
      )
        throw Error("Wallet unavailable");
      setMember(data.member);
      setOrganization(data.organization);
      setSummary({
        personal: data.savingsBreakdown?.personal ?? null,
        programme: data.savingsBreakdown?.programme ?? null,
        test: !!data.testWallet,
      });
      setWalletBalance(balance);
    } catch (error) {
      if (n !== generation.current) return;
      console.error("Error fetching member data:", error);
      setLoadError(true);
      toast.error("Failed to load member data");
    } finally {
      if (n === generation.current) {
        setRefreshing(false);
        setLoading(false);
      }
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
          className="mt-4 rounded-lg bg-blue-700 px-4 py-2 text-white"
        >
          Try again
        </button>
      </main>
    );

  const ready = !loadError && !refreshing;
  const combined =
    summary?.personal == null || summary.programme == null
      ? null
      : (Math.round(summary.personal * 100) +
          Math.round(summary.programme * 100)) /
        100;
  const amount = (v: unknown) =>
    refreshing ? "Refreshing…" : memberMoney(ready ? v : null);
  return (
    <div className="min-h-screen bg-slate-50">
      <MemberNav member={member} organization={organization} />
      <main data-savings-flow="" className="container mx-auto px-4 py-6">
        <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">
            My savings
          </h1>
          <WorkspaceLink
            className="text-sm font-medium text-blue-700"
            href="/member/wallet"
          >
            Wallet activity →
          </WorkspaceLink>
        </header>
        {summary?.test && (
          <p className="mb-3 text-sm text-amber-800">
            Test mode · Simulated balances
          </p>
        )}
        <section
          aria-label="Savings balances"
          className="mb-6 grid overflow-hidden rounded-2xl border bg-white sm:grid-cols-2 xl:grid-cols-4"
        >
          {(
            [
              ["Total saved", combined],
              ["Personal goals", summary?.personal],
              ["Cooperative programmes", summary?.programme],
              ["Available in wallet", walletBalance],
            ] as const
          ).map(([label, value], i) => (
            <div
              key={label}
              className={
                "min-w-0 p-4 sm:p-5 " +
                (i === 0
                  ? "bg-blue-700 text-white"
                  : i === 3
                    ? "bg-blue-50 text-blue-950"
                    : "text-slate-900")
              }
            >
              <p className="text-xs font-medium">{label}</p>
              <p className="mt-1 break-words text-xl font-semibold tabular-nums">
                {amount(value)}
              </p>
              {i === 0 && (
                <p className="mt-1 text-xs text-blue-100">
                  Includes locked and reserved savings
                </p>
              )}
              {i === 3 && (
                <p className="mt-1 text-xs text-blue-800">
                  Separate from savings
                </p>
              )}
            </div>
          ))}
        </section>
        {loadError && (
          <p role="alert" className="mb-4 text-sm text-amber-800">
            Wallet information could not be refreshed. Retry before making a
            contribution.
            <button className="ml-3 underline" onClick={fetchMemberData}>
              Refresh wallet
            </button>
          </p>
        )}
        <nav
          aria-label="Savings activities"
          className="mb-6 flex flex-wrap gap-2 border-b pb-3"
        >
          {[
            ["programmes", "My programmes"],
            ["explore", "Join a programme"],
            ["personal", "Personal goals"],
          ].map(([key, name]) => (
            <button
              key={key}
              aria-pressed={tab === key}
              onClick={() => show(key)}
              className={
                "rounded-lg px-3 py-2 text-sm font-medium " +
                (tab === key
                  ? "bg-blue-700 text-white"
                  : "text-slate-600 hover:bg-blue-50")
              }
            >
              {name}
            </button>
          ))}
        </nav>
        {tab === "personal" ? (
          <MemberSavings
            walletAvailable={ready}
            walletBalance={walletBalance}
            onWalletUpdate={fetchMemberData}
          />
        ) : (
          <MemberSavingsDashboard
            browse={tab === "explore"}
            onBrowseChange={(browse) => show(browse ? "explore" : "programmes")}
            initialProgramId={initialProgramId}
            walletAvailable={ready}
            onWalletUpdate={fetchMemberData}
            memberId={member.id}
            organizationId={organization.id}
            walletBalance={walletBalance}
          />
        )}
      </main>
    </div>
  );
}
