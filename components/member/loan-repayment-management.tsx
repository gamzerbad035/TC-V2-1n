"use client";
import { useActionPassword } from "./use-action-password";

import { useRef, useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  CreditCard,
  Loader2,
  AlertCircle,
  CheckCircle,
  Calendar,
  DollarSign,
  TrendingUp,
  Download,
  AlertTriangle,
} from "lucide-react";
import { format } from "date-fns";
import { Progress } from "@/components/ui/progress";

interface RepaymentScheduleItem {
  id: string;
  installment_number: number;
  due_date: string;
  principal_amount: number;
  interest_amount: number;
  total_amount: number;
  amount_paid: number;
  balance: number;
  status: string;
  paid_date?: string;
  days_overdue: number;
}

interface Repayment {
  id: string;
  amount: number;
  payment_date: string;
  payment_method: string;
  reference_number: string;
}

interface Loan {
  id: string;
  loan_amount: number;
  total_amount: number;
  balance: number;
  amount_paid: number;
  monthly_payment: number;
  interest_rate: number;
  duration_months: number;
  loan_types: {
    name: string;
  };
}

interface LoanRepaymentManagementProps {
  loanId: string;
  walletBalance: number;
}

export function LoanRepaymentManagement({
  loanId,
  walletBalance,
}: LoanRepaymentManagementProps) {
  const { requestPassword, passwordDialog } = useActionPassword();
  const router = useRouter();
  const repaymentRequest = useRef<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loan, setLoan] = useState<Loan | null>(null);
  const [schedule, setSchedule] = useState<RepaymentScheduleItem[]>([]);
  const [repayments, setRepayments] = useState<Repayment[]>([]);
  const [paymentDialogOpen, setPaymentDialogOpen] = useState(false);
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentType, setPaymentType] = useState<"monthly" | "custom" | "full">(
    "monthly",
  );
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchData();
  }, [loanId]);

  const fetchData = async () => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/member/loans/repayment-schedule?loanId=${loanId}`,
        {
          credentials: "include",
        },
      );

      if (!res.ok) {
        throw new Error("Failed to fetch repayment schedule");
      }

      const data = await res.json();
      setLoan(data.loan);
      setSchedule(data.schedule);
      setRepayments(data.repayments);

      // Set default payment amount to monthly payment
      if (data.loan?.monthly_payment) {
        setPaymentAmount(data.loan.monthly_payment.toString());
      }
    } catch (error) {
      console.error("Fetch error:", error);
      setError(error instanceof Error ? error.message : "Failed to load data");
    } finally {
      setLoading(false);
    }
  };

  const handlePaymentTypeChange = (type: "monthly" | "custom" | "full") => {
    setPaymentType(type);
    if (type === "monthly" && loan) {
      setPaymentAmount(loan.monthly_payment.toString());
    } else if (type === "full" && loan) {
      setPaymentAmount(loan.balance.toString());
    } else {
      setPaymentAmount("");
    }
  };

  const calculateEarlyPaymentSavings = (amount: number): number => {
    if (!loan || amount <= 0) return 0;

    // Simple calculation: if paying more than monthly, calculate interest savings
    const remainingMonths = schedule.filter(
      (s) => s.status === "pending",
    ).length;
    if (remainingMonths === 0) return 0;

    const regularInterest =
      (loan.balance - loan.loan_amount) *
      (remainingMonths / loan.duration_months);
    const newInterest = Math.max(
      0,
      regularInterest - (amount - loan.monthly_payment) * 0.05,
    );

    return Math.max(0, regularInterest - newInterest);
  };

  const handleMakePayment = async () => {
    const amount = Number(paymentAmount);

    if (!amount || amount <= 0) {
      setError("Please enter a valid amount");
      return;
    }

    if (amount > walletBalance) {
      setError(
        `Insufficient wallet balance. You have ₦${walletBalance.toLocaleString()}`,
      );
      return;
    }

    if (loan && amount > loan.balance) {
      setError(
        `Amount exceeds remaining balance of ₦${loan.balance.toLocaleString()}`,
      );
      return;
    }

    setProcessing(true);
    setError(null);

    try {
      const password = await requestPassword(
        "Repay this loan from your wallet.",
      );
      if (!password) return;
      const res = await fetch("/api/member/loan/repay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          password,
          requestId: (repaymentRequest.current ||= crypto.randomUUID()),
          loanId,
          amount,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Failed to process repayment");
      }

      repaymentRequest.current = null;
      setPaymentDialogOpen(false);
      fetchData();
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to process repayment",
      );
    } finally {
      setProcessing(false);
    }
  };

  const getStatusBadge = (status: string, daysOverdue: number) => {
    if (status === "paid") {
      return (
        <Badge className="bg-green-100 text-green-700 border-green-200">
          <CheckCircle className="h-3 w-3 mr-1" />
          Paid
        </Badge>
      );
    } else if (status === "overdue" || daysOverdue > 0) {
      return (
        <Badge className="bg-red-100 text-red-700 border-red-200">
          <AlertTriangle className="h-3 w-3 mr-1" />
          Overdue
        </Badge>
      );
    } else if (status === "partial") {
      return (
        <Badge className="bg-orange-100 text-orange-700 border-orange-200">
          Partial
        </Badge>
      );
    } else {
      return (
        <Badge className="bg-gray-100 text-gray-700 border-gray-200">
          Pending
        </Badge>
      );
    }
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency: "NGN",
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(amount);
  };

  const repaymentPercentage = loan
    ? Math.round((loan.amount_paid / loan.total_amount) * 100)
    : 0;
  const nextDueInstallment = schedule.find(
    (s) => s.status === "pending" || s.status === "partial",
  );
  const overdueInstallments = schedule.filter(
    (s) => s.status === "overdue" || s.days_overdue > 0,
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center p-12">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!loan) {
    return (
      <Alert variant="destructive">
        <AlertCircle className="h-4 w-4" />
        <AlertDescription>Failed to load loan details</AlertDescription>
      </Alert>
    );
  }

  return (
    <div className="space-y-6">
      {passwordDialog}
      {/* Loan Summary */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>{loan.loan_types.name}</CardTitle>
              <CardDescription>Loan Repayment Overview</CardDescription>
            </div>
            <Button onClick={() => setPaymentDialogOpen(true)} size="lg">
              <CreditCard className="h-4 w-4 mr-2" />
              Make Payment
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Overdue Warning */}
          {overdueInstallments.length > 0 && (
            <Alert variant="destructive">
              <AlertTriangle className="h-4 w-4" />
              <AlertTitle>Payment Overdue</AlertTitle>
              <AlertDescription>
                You have {overdueInstallments.length} overdue installment
                {overdueInstallments.length > 1 ? "s" : ""}. Please make a
                payment as soon as possible.
              </AlertDescription>
            </Alert>
          )}

          {/* Progress */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">Repayment Progress</span>
              <span className="text-sm font-bold">{repaymentPercentage}%</span>
            </div>
            <Progress value={repaymentPercentage} className="h-3" />
          </div>

          {/* Summary Grid */}
          <div className="grid gap-4 md:grid-cols-4">
            <div className="p-4 rounded-lg border bg-card">
              <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
                <DollarSign className="h-4 w-4" />
                <span>Total Loan</span>
              </div>
              <p className="text-xl font-bold">
                {formatCurrency(loan.total_amount)}
              </p>
            </div>
            <div className="p-4 rounded-lg border bg-green-50">
              <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
                <CheckCircle className="h-4 w-4" />
                <span>Amount Paid</span>
              </div>
              <p className="text-xl font-bold text-green-600">
                {formatCurrency(loan.amount_paid)}
              </p>
            </div>
            <div className="p-4 rounded-lg border bg-orange-50">
              <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
                <TrendingUp className="h-4 w-4" />
                <span>Balance</span>
              </div>
              <p className="text-xl font-bold text-orange-600">
                {formatCurrency(loan.balance)}
              </p>
            </div>
            <div className="p-4 rounded-lg border bg-card">
              <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
                <Calendar className="h-4 w-4" />
                <span>Monthly Payment</span>
              </div>
              <p className="text-xl font-bold">
                {formatCurrency(loan.monthly_payment)}
              </p>
            </div>
          </div>

          {/* Next Payment Due */}
          {nextDueInstallment && (
            <div className="p-4 rounded-lg border bg-primary/5 border-primary/20">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">
                    Next Payment Due
                  </p>
                  <p className="text-lg font-bold">
                    {format(
                      new Date(nextDueInstallment.due_date),
                      "dd MMM yyyy",
                    )}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-sm text-muted-foreground">Amount Due</p>
                  <p className="text-lg font-bold">
                    {formatCurrency(nextDueInstallment.total_amount)}
                  </p>
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Repayment Schedule */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Repayment Schedule</CardTitle>
              <CardDescription>
                Complete breakdown of your installments
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border overflow-hidden">
            <div className="max-h-[500px] overflow-y-auto">
              <Table>
                <TableHeader className="sticky top-0 bg-background">
                  <TableRow>
                    <TableHead className="w-20">#</TableHead>
                    <TableHead>Due Date</TableHead>
                    <TableHead className="text-right">Principal</TableHead>
                    <TableHead className="text-right">Interest</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                    <TableHead className="text-right">Paid</TableHead>
                    <TableHead className="text-right">Balance</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {schedule.map((item) => {
                    const isOverdue =
                      item.status === "overdue" || item.days_overdue > 0;
                    const isPaid = item.status === "paid";

                    return (
                      <TableRow
                        key={item.id}
                        className={
                          isOverdue ? "bg-red-50" : isPaid ? "bg-green-50" : ""
                        }
                      >
                        <TableCell className="font-medium">
                          <Badge variant="outline">
                            {item.installment_number}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div>
                            <p>
                              {format(new Date(item.due_date), "dd MMM yyyy")}
                            </p>
                            {isOverdue && !isPaid && (
                              <p className="text-xs text-red-600 font-medium">
                                {item.days_overdue} day
                                {item.days_overdue > 1 ? "s" : ""} overdue
                              </p>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-right font-mono text-sm">
                          {formatCurrency(item.principal_amount)}
                        </TableCell>
                        <TableCell className="text-right font-mono text-sm text-orange-600">
                          {formatCurrency(item.interest_amount)}
                        </TableCell>
                        <TableCell className="text-right font-mono font-semibold">
                          {formatCurrency(item.total_amount)}
                        </TableCell>
                        <TableCell className="text-right font-mono text-sm text-green-600">
                          {formatCurrency(item.amount_paid)}
                        </TableCell>
                        <TableCell className="text-right font-mono text-sm">
                          {formatCurrency(item.balance)}
                        </TableCell>
                        <TableCell>
                          {getStatusBadge(item.status, item.days_overdue)}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Repayment History */}
      {repayments.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Payment History</CardTitle>
            <CardDescription>Your recent loan payments</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Method</TableHead>
                  <TableHead>Reference</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {repayments.map((payment) => (
                  <TableRow key={payment.id}>
                    <TableCell>
                      {format(
                        new Date(payment.payment_date),
                        "dd MMM yyyy, h:mm a",
                      )}
                    </TableCell>
                    <TableCell className="font-semibold">
                      {formatCurrency(payment.amount)}
                    </TableCell>
                    <TableCell className="capitalize">
                      {payment.payment_method}
                    </TableCell>
                    <TableCell className="font-mono text-sm text-muted-foreground">
                      {payment.reference_number}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {/* Payment Dialog */}
      <Dialog open={paymentDialogOpen} onOpenChange={setPaymentDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Make Loan Payment</DialogTitle>
            <DialogDescription>
              Choose payment amount and confirm payment from your wallet
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {error && (
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}

            <div className="p-3 rounded-lg bg-muted">
              <p className="text-sm text-muted-foreground">
                Available Wallet Balance
              </p>
              <p className="text-xl font-bold">
                {formatCurrency(walletBalance)}
              </p>
            </div>

            <div className="space-y-2">
              <Label>Payment Type</Label>
              <div className="grid gap-2">
                <Button
                  variant={paymentType === "monthly" ? "default" : "outline"}
                  onClick={() => handlePaymentTypeChange("monthly")}
                  className="justify-start"
                >
                  Monthly Payment - {formatCurrency(loan.monthly_payment)}
                </Button>
                <Button
                  variant={paymentType === "full" ? "default" : "outline"}
                  onClick={() => handlePaymentTypeChange("full")}
                  className="justify-start"
                >
                  Full Payment - {formatCurrency(loan.balance)}
                  {calculateEarlyPaymentSavings(loan.balance) > 0 && (
                    <Badge variant="secondary" className="ml-2">
                      Save{" "}
                      {formatCurrency(
                        calculateEarlyPaymentSavings(loan.balance),
                      )}
                    </Badge>
                  )}
                </Button>
                <Button
                  variant={paymentType === "custom" ? "default" : "outline"}
                  onClick={() => handlePaymentTypeChange("custom")}
                  className="justify-start"
                >
                  Custom Amount
                </Button>
              </div>
            </div>

            {paymentType === "custom" && (
              <div className="space-y-2">
                <Label htmlFor="amount">Payment Amount (₦)</Label>
                <Input
                  id="amount"
                  type="number"
                  placeholder="Enter amount"
                  value={paymentAmount}
                  onChange={(e) => setPaymentAmount(e.target.value)}
                  min={1}
                  max={loan.balance}
                />
                {Number(paymentAmount) > loan.monthly_payment && (
                  <p className="text-sm text-green-600">
                    Early payment savings:{" "}
                    {formatCurrency(
                      calculateEarlyPaymentSavings(Number(paymentAmount)),
                    )}
                  </p>
                )}
              </div>
            )}

            {paymentType !== "custom" && (
              <div className="space-y-2">
                <Label>Payment Amount</Label>
                <div className="text-2xl font-bold">
                  {formatCurrency(Number(paymentAmount))}
                </div>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setPaymentDialogOpen(false)}
              disabled={processing}
            >
              Cancel
            </Button>
            <Button
              onClick={handleMakePayment}
              disabled={processing || !paymentAmount}
            >
              {processing ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Processing...
                </>
              ) : (
                <>
                  <CheckCircle className="h-4 w-4 mr-2" />
                  Confirm Payment
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
