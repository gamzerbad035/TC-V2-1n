"use client";

import { useState, useEffect } from "react";
import { productQuote } from "@/lib/loan-quote";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Calculator,
  Download,
  TrendingUp,
  Calendar,
  DollarSign,
  Percent,
} from "lucide-react";
import { format, addMonths } from "date-fns";

interface LoanType {
  id: string;
  name: string;
  interest_rate: number;
  interest_type?: string;
  processing_fee_percent?: number;
  min_amount: number;
  max_amount: number;
  min_duration_months: number;
  max_duration_months: number;
}

interface RepaymentScheduleItem {
  installmentNumber: number;
  dueDate: Date;
  principalAmount: number;
  interestAmount: number;
  feeAmount: number;
  totalAmount: number;
  balance: number;
}

interface LoanCalculation {
  loanAmount: number;
  interestRate: number;
  durationMonths: number;
  totalInterest: number;
  feeAmount: number;
  totalAmount: number;
  monthlyPayment: number;
  schedule: RepaymentScheduleItem[];
}

interface InteractiveLoanCalculatorProps {
  loanTypes: LoanType[];
  onApplyWithCalculation?: (
    calculation: LoanCalculation,
    loanTypeId: string,
  ) => void;
}

export function InteractiveLoanCalculator({
  loanTypes,
  onApplyWithCalculation,
}: InteractiveLoanCalculatorProps) {
  const [selectedLoanType, setSelectedLoanType] = useState<string>("");
  const [loanAmount, setLoanAmount] = useState<string>("");
  const [duration, setDuration] = useState<string>("");
  const [calculation, setCalculation] = useState<LoanCalculation | null>(null);

  const selectedType = loanTypes.find((lt) => lt.id === selectedLoanType);

  // Calculate loan details
  useEffect(() => {
    if (!selectedType || !loanAmount || !duration) {
      setCalculation(null);
      return;
    }

    const principal = Number(loanAmount);
    const months = Number(duration);
    let quote;
    try {
      if (
        principal < selectedType.min_amount ||
        principal > selectedType.max_amount ||
        months < selectedType.min_duration_months ||
        months > selectedType.max_duration_months
      )
        throw Error();
      quote = productQuote(principal, selectedType, months);
    } catch {
      setCalculation(null);
      return;
    }
    const { totalInterest, totalAmount, monthlyPayment } = quote;
    const today = new Date();
    const schedule: RepaymentScheduleItem[] = quote.schedule.map((item) => ({
      ...item,
      dueDate: addMonths(today, item.installmentNumber),
    }));

    setCalculation({
      loanAmount: principal,
      interestRate: selectedType.interest_rate,
      durationMonths: months,
      totalInterest,
      feeAmount: quote.feeAmount,
      totalAmount,
      monthlyPayment,
      schedule,
    });
  }, [selectedLoanType, loanAmount, duration, selectedType]);

  const handleDownloadSchedule = () => {
    if (!calculation) return;

    let csv =
      "Installment,Due Date,Principal (₦),Interest (₦),Fee (₦),Total (₦),Balance (₦)\n";

    calculation.schedule.forEach((item) => {
      csv += `${item.installmentNumber},${format(item.dueDate, "dd/MM/yyyy")},${item.principalAmount.toFixed(2)},${item.interestAmount.toFixed(2)},${item.feeAmount.toFixed(2)},${item.totalAmount.toFixed(2)},${item.balance.toFixed(2)}\n`;
    });

    const blob = new Blob([csv], { type: "text/csv" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `loan-schedule-${format(new Date(), "yyyy-MM-dd")}.csv`;
    a.click();
    window.URL.revokeObjectURL(url);
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency: "NGN",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  };

  return (
    <div className="space-y-6">
      {/* Calculator Input Card */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Calculator className="h-5 w-5 text-primary" />
            <CardTitle>Loan Calculator</CardTitle>
          </div>
          <CardDescription>
            Calculate your monthly payments and see your complete repayment
            schedule
          </CardDescription>
          {selectedType && (
            <p className="text-xs text-blue-700">
              {selectedType.interest_type === "reducing"
                ? "Reducing balance"
                : "Flat rate"}{" "}
              · {selectedType.processing_fee_percent || 0}% one-time fee
            </p>
          )}
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Loan Type */}
          <div className="space-y-2">
            <Label htmlFor="calc-loan-type">Loan Type *</Label>
            <Select
              value={selectedLoanType}
              onValueChange={setSelectedLoanType}
            >
              <SelectTrigger id="calc-loan-type">
                <SelectValue placeholder="Select loan type" />
              </SelectTrigger>
              <SelectContent>
                {loanTypes.map((type) => (
                  <SelectItem key={type.id} value={type.id}>
                    <div className="flex items-center justify-between gap-4">
                      <span>{type.name}</span>
                      <Badge variant="secondary">
                        {type.interest_rate}% p.a.
                      </Badge>
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {/* Loan Amount */}
            <div className="space-y-2">
              <Label htmlFor="calc-amount">Loan Amount (₦) *</Label>
              <Input
                id="calc-amount"
                type="number"
                placeholder="Enter amount"
                value={loanAmount}
                onChange={(e) => setLoanAmount(e.target.value)}
                min={selectedType?.min_amount}
                max={selectedType?.max_amount}
              />
              {selectedType && (
                <p className="text-xs text-muted-foreground">
                  Min: ₦{selectedType.min_amount.toLocaleString()} | Max: ₦
                  {selectedType.max_amount.toLocaleString()}
                </p>
              )}
            </div>

            {/* Duration */}
            <div className="space-y-2">
              <Label htmlFor="calc-duration">Repayment Period *</Label>
              <Select value={duration} onValueChange={setDuration}>
                <SelectTrigger id="calc-duration">
                  <SelectValue placeholder="Select duration" />
                </SelectTrigger>
                <SelectContent>
                  {selectedType &&
                    Array.from(
                      {
                        length:
                          selectedType.max_duration_months -
                          selectedType.min_duration_months +
                          1,
                      },
                      (_, i) => selectedType.min_duration_months + i,
                    ).map((months) => (
                      <SelectItem key={months} value={months.toString()}>
                        {months} months ({Math.floor(months / 12)} year
                        {months >= 24 ? "s" : ""}{" "}
                        {months % 12 > 0 ? `${months % 12} months` : ""})
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {selectedType && (
            <div className="p-4 rounded-lg bg-muted/50 border">
              <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
                <Percent className="h-4 w-4" />
                <span>Interest Rate</span>
              </div>
              <p className="text-xl font-bold">
                {selectedType.interest_rate}% per annum
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Calculation Results */}
      {calculation && (
        <>
          {/* Summary Cards */}
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
                  <DollarSign className="h-4 w-4" />
                  <span>Monthly Payment</span>
                </div>
                <p className="text-2xl font-bold text-primary">
                  {formatCurrency(calculation.monthlyPayment)}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
                  <TrendingUp className="h-4 w-4" />
                  <span>Total Interest</span>
                </div>
                <p className="text-2xl font-bold">
                  {formatCurrency(calculation.totalInterest)}
                  <span className="block text-xs text-slate-600">
                    Fee {formatCurrency(calculation.feeAmount)}
                  </span>
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
                  <Calculator className="h-4 w-4" />
                  <span>Total Repayment</span>
                </div>
                <p className="text-2xl font-bold">
                  {formatCurrency(calculation.totalAmount)}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
                  <Calendar className="h-4 w-4" />
                  <span>Loan Maturity</span>
                </div>
                <p className="text-lg font-bold">
                  {format(
                    calculation.schedule[calculation.schedule.length - 1]
                      .dueDate,
                    "MMM yyyy",
                  )}
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Repayment Schedule */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle>Repayment Schedule</CardTitle>
                  <CardDescription>
                    Complete breakdown of your {calculation.durationMonths}
                    -month repayment plan
                  </CardDescription>
                </div>
                <Button
                  onClick={handleDownloadSchedule}
                  variant="outline"
                  size="sm"
                >
                  <Download className="h-4 w-4 mr-2" />
                  Download CSV
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <div className="rounded-md border overflow-hidden">
                <div className="max-h-[400px] overflow-y-auto">
                  <Table>
                    <TableHeader className="sticky top-0 bg-background">
                      <TableRow>
                        <TableHead className="w-24">Month</TableHead>
                        <TableHead>Due Date</TableHead>
                        <TableHead className="text-right">Principal</TableHead>
                        <TableHead className="text-right">Interest</TableHead>
                        <TableHead>Fee</TableHead>
                        <TableHead className="text-right">Total</TableHead>
                        <TableHead className="text-right">Balance</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {calculation.schedule.map((item) => (
                        <TableRow key={item.installmentNumber}>
                          <TableCell className="font-medium">
                            <Badge variant="outline">
                              {item.installmentNumber}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            {format(item.dueDate, "dd MMM yyyy")}
                          </TableCell>
                          <TableCell className="text-right font-mono">
                            {formatCurrency(item.principalAmount)}
                          </TableCell>
                          <TableCell className="text-right font-mono text-orange-600">
                            {formatCurrency(item.interestAmount)}
                          </TableCell>
                          <TableCell className="text-right font-mono">
                            {formatCurrency(item.feeAmount)}
                          </TableCell>
                          <TableCell className="text-right font-mono font-semibold">
                            {formatCurrency(item.totalAmount)}
                          </TableCell>
                          <TableCell className="text-right font-mono text-muted-foreground">
                            {formatCurrency(item.balance)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>

              {/* Summary Footer */}
              <div className="mt-4 p-4 rounded-lg bg-primary/5 border border-primary/20">
                <div className="grid gap-2 md:grid-cols-3">
                  <div>
                    <p className="text-sm text-muted-foreground">
                      Total Principal
                    </p>
                    <p className="text-lg font-bold">
                      {formatCurrency(calculation.loanAmount)}
                    </p>
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">
                      Total Interest
                    </p>
                    <p className="text-lg font-bold text-orange-600">
                      {formatCurrency(calculation.totalInterest)}
                      <span className="block text-xs text-slate-600">
                        Fee {formatCurrency(calculation.feeAmount)}
                      </span>
                    </p>
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">
                      Total to Repay
                    </p>
                    <p className="text-lg font-bold text-primary">
                      {formatCurrency(calculation.totalAmount)}
                    </p>
                  </div>
                </div>
              </div>

              {/* Apply Button */}
              {onApplyWithCalculation && (
                <Button
                  onClick={() =>
                    onApplyWithCalculation(calculation, selectedLoanType)
                  }
                  className="w-full mt-4"
                  size="lg"
                >
                  Apply for This Loan
                </Button>
              )}
            </CardContent>
          </Card>
        </>
      )}

      {/* Help Text */}
      {!calculation && (
        <Card className="bg-muted/30">
          <CardContent className="pt-6">
            <div className="text-center space-y-2">
              <Calculator className="h-12 w-12 mx-auto text-muted-foreground" />
              <p className="text-sm text-muted-foreground">
                Select a loan type, enter the amount and duration to calculate
                your repayment schedule
              </p>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
