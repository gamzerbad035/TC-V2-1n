"use client";
import { useActionPassword } from "./use-action-password";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog";
import { useMemberRequestKey } from "@/lib/member-request-key";
import { savingsAmount } from "@/lib/savings-goal";
import { toast } from "sonner";
import { memberMoney } from "@/lib/member-dashboard";

interface Props {
  loan: {
    id: string;
    purpose?: string;
    loan_amount: number;
    monthly_payment?: number;
  };
  walletBalance?: number;
  remainingBalance: number;
  onSuccess?: () => void;
}
export function LoanRepaymentDialog({
  loan,
  remainingBalance,
  onSuccess,
}: Props) {
  const { requestPassword, passwordDialog } = useActionPassword();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [balance, setBalance] = useState<number | null>(null);
  const [amount, setAmount] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const busy = useRef(false);
  const key = useMemberRequestKey();
  useEffect(() => {
    if (!open) return;
    let active = true;
    setBalance(null);
    void (async () => {
      try {
        const response = await fetch("/api/member/wallet", {
          credentials: "include",
          cache: "no-store",
        });
        if (response.status === 401) router.replace("/member/login");
        const data = await response.json();
        if (
          !response.ok ||
          !data.wallet ||
          !Number.isFinite(Number(data.wallet.balance))
        )
          throw Error();
        if (active) {
          setBalance(Number(data.wallet.balance));
          setError("");
        }
      } catch {
        if (active)
          setError(
            "Your wallet balance could not be loaded. Retry before paying.",
          );
      }
    })();
    return () => {
      active = false;
    };
  }, [open, refresh, router]);
  const pay = async () => {
    if (busy.current || balance === null) return;
    const value = savingsAmount(amount);
    if (value === null || value > balance || value > remainingBalance) {
      setError(
        "Enter a positive amount within your wallet and outstanding loan balances, with at most two decimal places.",
      );
      return;
    }
    busy.current = true;
    setPending(true);
    setError("");
    try {
      const password = await requestPassword(
        "Repay this loan from your wallet.",
      );
      if (!password) return;
      const response = await fetch("/api/member/loan/repay", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          password,
          requestId: key.get({ loanId: loan.id, amount: value }),
          loanId: loan.id,
          amount: value,
        }),
      });
      const data = await response.json();
      if (!response.ok)
        throw Error(data.error || "Repayment could not be completed.");
      toast.success("Loan repayment completed.");
      key.clear();
      setOpen(false);
      setAmount("");
      setBalance(null);
      onSuccess?.();
      router.refresh();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Connection interrupted. Retry with the same amount.",
      );
    } finally {
      busy.current = false;
      setPending(false);
    }
  };
  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (!busy.current) setOpen(value);
      }}
    >
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          Repay loan
        </Button>
      </DialogTrigger>
      {passwordDialog}
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Repay your loan</DialogTitle>
          <DialogDescription>
            Confirm a payment from your member wallet to your cooperative. Only
            funded, outstanding loans can be repaid.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <p className="text-sm">
            Wallet:{" "}
            <strong>
              {balance === null ? "Unavailable" : memberMoney(balance)}
            </strong>{" "}
            · Outstanding: <strong>{memberMoney(remainingBalance)}</strong>
          </p>
          {balance === null && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setRefresh((value) => value + 1)}
            >
              Refresh wallet
            </Button>
          )}
          <div className="space-y-2">
            <Label htmlFor={"repay-" + loan.id}>Amount (NGN)</Label>
            <Input
              id={"repay-" + loan.id}
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              type="number"
              min="0.01"
              max={Math.min(balance ?? 0, remainingBalance)}
              step="0.01"
              inputMode="decimal"
              disabled={pending || balance === null}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            {Number(loan.monthly_payment) > 0 && (
              <Button
                size="sm"
                variant="outline"
                disabled={pending || balance === null}
                onClick={() =>
                  setAmount(
                    Math.min(
                      Number(loan.monthly_payment),
                      remainingBalance,
                    ).toFixed(2),
                  )
                }
              >
                Monthly amount
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              disabled={pending || balance === null}
              onClick={() => setAmount(Number(remainingBalance).toFixed(2))}
            >
              Outstanding balance
            </Button>
          </div>
          {error && (
            <p role="alert" className="text-sm text-red-700">
              {error}
            </p>
          )}
        </div>
        <DialogFooter className="gap-2">
          <Button
            variant="outline"
            disabled={pending}
            onClick={() => setOpen(false)}
          >
            Cancel
          </Button>
          <Button
            disabled={pending || balance === null || !amount}
            onClick={pay}
          >
            {pending ? "Paying…" : "Confirm payment"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
