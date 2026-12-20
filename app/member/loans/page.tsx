"use client";
import WorkspaceLink from "@/components/shared/navigation-link";
import { LoanRepaymentDialog } from "@/components/member/loan-repayment-dialog";
import { MultiStepLoanApplication } from "@/components/member/multi-step-loan-application";
import { loanIsPayable } from "@/lib/member-dashboard";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { MemberNav } from "@/components/member/member-nav";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { TrendingUp, Plus, Loader2, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import Link from "next/link";

export default function MemberLoansPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [member, setMember] = useState<any>(null);
  const [organization, setOrganization] = useState<any>(null);
  const [loans, setLoans] = useState<any[]>([]);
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
        setError(
          "Your cooperative’s loan products could not be loaded. Please retry.",
        );
      }

      setMember(loansData.member);
      setOrganization(loansData.organization);
      setLoans(loansData.loans || []);
      const availableTypes = typesRes.ok ? typesData.loanTypes || [] : [];
      setLoanTypes(availableTypes);
      if (!handledOffer.current && typesRes.ok && !typesData.error) {
        handledOffer.current = true;
        const product = new URLSearchParams(window.location.search).get(
          "product",
        );
        if (product) {
          if (availableTypes.some((type: any) => type.id === product)) {
            setInitialLoanTypeId(product);
            if (["active", "approved"].includes(loansData.member?.status))
              setApplyDialogOpen(true);
          } else {
            setError(
              "This loan offer is no longer available from your cooperative. Choose a current product.",
            );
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

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency: "NGN",
    }).format(amount || 0);
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "approved":
        return <Badge className="bg-blue-100 text-blue-700">Approved</Badge>;
      case "active":
      case "defaulted":
      case "disbursed":
        return <Badge className="bg-green-100 text-green-700">Active</Badge>;
      case "pending":
        return <Badge className="bg-yellow-100 text-yellow-700">Pending</Badge>;
      case "rejected":
        return <Badge className="bg-red-100 text-red-700">Rejected</Badge>;
      case "completed":
        return <Badge className="bg-gray-100 text-gray-700">Completed</Badge>;
      default:
        return <Badge variant="secondary">{status}</Badge>;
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

  const activeLoans = loans.filter((l) => loanIsPayable(l.status));
  const pendingLoans = loans.filter(
    (l) => l.status === "pending" || l.status === "approved",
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
          <Dialog open={applyDialogOpen} onOpenChange={setApplyDialogOpen}>
            <DialogTrigger asChild>
              <Button disabled={!canApplyForLoan || loanTypes.length === 0}>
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

        {loanTypes.length === 0 && !loading && !error && (
          <Alert className="mb-6">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>No Loan Types Available</AlertTitle>
            <AlertDescription>
              Your cooperative has not set up any loan types yet. Please contact
              your administrator.
            </AlertDescription>
          </Alert>
        )}

        {/* Summary Cards */}
        <div className="grid grid-cols-2 gap-4 mb-6 md:grid-cols-4">
          <Card>
            <CardHeader className="pb-2 p-4">
              <CardDescription className="text-xs">
                Active Loans
              </CardDescription>
              <CardTitle className="text-2xl">{activeLoans.length}</CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2 p-4">
              <CardDescription className="text-xs">Pending</CardDescription>
              <CardTitle className="text-2xl">{pendingLoans.length}</CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2 p-4">
              <CardDescription className="text-xs">
                Total Borrowed
              </CardDescription>
              <CardTitle className="text-xl">
                {formatCurrency(
                  loans
                    .filter(
                      (l) =>
                        loanIsPayable(l.status) || l.status === "completed",
                    )
                    .reduce((sum, l) => sum + Number(l.loan_amount || 0), 0),
                )}
              </CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2 p-4">
              <CardDescription className="text-xs">Outstanding</CardDescription>
              <CardTitle className="text-xl text-red-600">
                {formatCurrency(
                  activeLoans.reduce(
                    (sum, l) => sum + Number(l.balance || 0),
                    0,
                  ),
                )}
              </CardTitle>
            </CardHeader>
          </Card>
        </div>

        {/* Loans List */}
        <Tabs defaultValue="all">
          <TabsList className="mb-4">
            <TabsTrigger value="all">All Loans</TabsTrigger>
            <TabsTrigger value="active">Active</TabsTrigger>
            <TabsTrigger value="pending">Pending</TabsTrigger>
          </TabsList>

          <TabsContent value="all">
            <LoansList
              loans={loans}
              formatCurrency={formatCurrency}
              getStatusBadge={getStatusBadge}
              onRepaymentSuccess={fetchData}
            />
          </TabsContent>
          <TabsContent value="active">
            <LoansList
              loans={activeLoans}
              formatCurrency={formatCurrency}
              getStatusBadge={getStatusBadge}
              onRepaymentSuccess={fetchData}
            />
          </TabsContent>
          <TabsContent value="pending">
            <LoansList
              loans={pendingLoans}
              formatCurrency={formatCurrency}
              getStatusBadge={getStatusBadge}
              onRepaymentSuccess={fetchData}
            />
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}

function LoansList({
  loans,
  formatCurrency,
  getStatusBadge,
  onRepaymentSuccess,
}: any) {
  if (loans.length === 0) {
    return (
      <Card>
        <CardContent className="py-12 text-center">
          <TrendingUp className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
          <h3 className="text-lg font-medium">No loans found</h3>
          <p className="text-sm text-muted-foreground">
            Apply for a loan to get started
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {loans.map((loan: any) => (
        <Card key={loan.id}>
          <CardContent className="p-4">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-semibold">
                  {loan.loan_types?.name || "Loan"}
                </h3>
                <p className="text-sm text-muted-foreground">
                  Applied:{" "}
                  {new Date(loan.application_date).toLocaleDateString()}
                </p>
                {loan.purpose && <p className="text-sm mt-1">{loan.purpose}</p>}
              </div>
              {getStatusBadge(loan.status)}
            </div>
            <div className="grid grid-cols-3 gap-4 mt-4 pt-4 border-t">
              <div>
                <p className="text-xs text-muted-foreground">Amount</p>
                <p className="font-semibold">
                  {formatCurrency(loan.loan_amount)}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Interest</p>
                <p className="font-semibold">{loan.interest_rate}% p.a.</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Duration</p>
                <p className="font-semibold">{loan.duration_months} months</p>
              </div>
            </div>
            {loan.pricing_snapshot && (
              <div className="mt-3 rounded-xl bg-blue-50 p-3 text-xs leading-6 text-[#062363]">
                <p>
                  {loan.pricing_snapshot.method === "reducing"
                    ? "Reducing balance"
                    : "Flat rate"}{" "}
                  · Interest{" "}
                  {formatCurrency(loan.pricing_snapshot.totalInterest)} · Fee{" "}
                  {formatCurrency(loan.pricing_snapshot.feeAmount)}
                </p>
                <p className="font-semibold">
                  Total {formatCurrency(loan.total_amount)} · Monthly{" "}
                  {formatCurrency(loan.monthly_payment)} · Final{" "}
                  {formatCurrency(loan.pricing_snapshot.finalPayment)}
                </p>
              </div>
            )}
            {loanIsPayable(loan.status) && (
              <div className="mt-4 pt-4 border-t">
                <div className="flex justify-between text-sm">
                  <span>Balance:</span>
                  <span className="font-semibold text-red-600">
                    {formatCurrency(loan.balance)}
                  </span>
                </div>
                <div className="mt-3 flex justify-end">
                  <LoanRepaymentDialog
                    loan={loan}
                    remainingBalance={Number(loan.balance || 0)}
                    onSuccess={onRepaymentSuccess}
                  />
                </div>
                <div className="flex justify-between text-sm">
                  <span>Monthly Payment:</span>
                  <span>{formatCurrency(loan.monthly_payment)}</span>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
