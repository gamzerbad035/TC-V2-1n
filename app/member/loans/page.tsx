"use client";
import WorkspaceLink from "@/components/shared/navigation-link";
import { LoanDesk } from "@/components/loans/loan-desk";
import { MultiStepLoanApplication } from "@/components/member/multi-step-loan-application";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { MemberNav } from "@/components/member/member-nav";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Plus, AlertTriangle } from "lucide-react";
import { toast } from "sonner";

export default function MemberLoansPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [member, setMember] = useState<any>(null);
  const [organization, setOrganization] = useState<any>(null);
  const [refresh, setRefresh] = useState(0);
  const [limited, setLimited] = useState(false);
  const [loanTypes, setLoanTypes] = useState<any[]>([]);
  const [applyDialogOpen, setApplyDialogOpen] = useState(false);
  const [initialLoanTypeId, setInitialLoanTypeId] = useState("");
  const handledOffer = useRef(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setError(null);

    try {
      const [loansRes, typesRes] = await Promise.all([
        fetch("/api/member/loans", { credentials: "include" }),
        fetch("/api/member/loan-types", { credentials: "include" }),
      ]);

      if (loansRes.status === 401 || typesRes.status === 401) {
        router.push("/member/login");
        return;
      }

      const loansData = await loansRes.json();
      const typesData = await typesRes.json();

      if (!loansRes.ok || loansData.error) {
        throw new Error(loansData.error);
      }

      if (!typesRes.ok || typesData.error) {
        console.error("Loan types error:", typesData.error);
        setError("Loan terms could not be loaded. Please retry.");
      }

      setMember(loansData.member);
      setOrganization(loansData.organization);
      setRefresh((n) => n + 1);
      const availableTypes = typesRes.ok ? typesData.loanTypes || [] : [];
      setLimited(!!typesData.planLimited);
      setLoanTypes(availableTypes);
      if (!handledOffer.current && typesRes.ok && !typesData.error) {
        handledOffer.current = true;
        const params = new URLSearchParams(window.location.search);
        const product = params.get("type") || params.get("product");
        if (product) {
          if (availableTypes.some((type: any) => type.id === product)) {
            setInitialLoanTypeId(product);
            if (["active", "approved"].includes(loansData.member?.status))
              setApplyDialogOpen(true);
          } else if (availableTypes.length) {
            setError("These loan terms are no longer available.");
          }
        }
      }
    } catch (error: any) {
      console.error("Error fetching loan data:", error);
      const errorMsg = error?.message || "Failed to load loan data";
      setError(errorMsg);
      toast.error(errorMsg);
    } finally {
      setLoading(false);
    }
  };

  // Members can apply for loans once their membership is approved
  const canApplyForLoan =
    member?.status === "approved" || member?.status === "active";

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
        <h1 className="text-xl font-semibold">Loans could not be loaded</h1>
        <p className="mt-3 text-sm text-slate-500">
          {error || "Refresh your account information to continue."}
        </p>
        <Button onClick={fetchData} className="mt-4">
          Try again
        </Button>
      </main>
    );

  return (
    <div className="min-h-screen bg-background">
      <MemberNav member={member} organization={organization} />

      <main className="container mx-auto px-4 py-6 md:py-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-foreground md:text-3xl">
              My loans
            </h1>
            <p className="text-sm text-muted-foreground">
              Check decisions, payment dates and outstanding balances.
            </p>
            <WorkspaceLink
              className="mt-2 inline-flex text-sm font-medium text-blue-700"
              href="/member/wallet"
            >
              Check wallet balance →
            </WorkspaceLink>
          </div>
          {canApplyForLoan && loanTypes.length > 0 && (
            <Dialog open={applyDialogOpen} onOpenChange={setApplyDialogOpen}>
              <DialogTrigger asChild>
                <Button>
                  <Plus className="mr-2 h-4 w-4" />
                  Apply for a loan
                </Button>
              </DialogTrigger>
              <DialogContent className="max-h-[92dvh] overflow-y-auto rounded-2xl bg-white p-3 sm:max-w-3xl sm:p-6 [&>*]:min-w-0 max-sm:[&_[data-slot=card-content]]:px-3 max-sm:[&_[data-slot=card-header]]:px-3 max-sm:[&_[data-slot=card-footer]]:px-3">
                <DialogHeader>
                  <DialogTitle>Loan application</DialogTitle>
                  <DialogDescription>
                    Provide the details your cooperative needs to review your
                    request. Approval does not confirm a payout.
                  </DialogDescription>
                </DialogHeader>
                <MultiStepLoanApplication
                  key={initialLoanTypeId || "new-loan"}
                  initialLoanTypeId={initialLoanTypeId}
                  loanTypes={loanTypes}
                  memberName={member.full_name || "Member"}
                  onSuccess={() => {
                    setApplyDialogOpen(false);
                    void fetchData();
                  }}
                />
              </DialogContent>
            </Dialog>
          )}
        </div>

        {error && (
          <Alert variant="destructive" className="mb-6">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>Error Loading Data</AlertTitle>
            <AlertDescription className="flex items-center justify-between">
              <span>{error}</span>
              <Button
                size="sm"
                variant="outline"
                className="ml-4"
                onClick={() => fetchData()}
              >
                Retry
              </Button>
            </AlertDescription>
          </Alert>
        )}

        {!canApplyForLoan && !error && (
          <Alert variant="destructive" className="mb-6">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>Membership Approval Required</AlertTitle>
            <AlertDescription>
              Your membership application is pending approval from the
              cooperative administrator. You will be able to apply for loans
              once your membership is approved.
            </AlertDescription>
          </Alert>
        )}

        {canApplyForLoan && loanTypes.length === 0 && !loading && !error && (
          <Alert className="mb-6">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>{limited ? "Applications unavailable on the current plan" : "No open loan offers"}</AlertTitle>
            <AlertDescription>
              {limited ? "Contact your cooperative about plan access." : "Your cooperative has no active lending rules. Completing identity verification alone cannot open applications."} You can still manage existing loans and repayments below.
            </AlertDescription>
          </Alert>
        )}

        {canApplyForLoan && (
          <LoanDesk
            refresh={refresh}
            intake={loanTypes.length ? "open" : "closed"}
          />
        )}
      </main>
    </div>
  );
}
