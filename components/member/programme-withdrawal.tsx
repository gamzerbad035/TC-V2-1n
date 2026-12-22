"use client";
import { savingsAmount } from "@/lib/savings-goal";
import { memberMoney } from "@/lib/member-dashboard";
import { useActionPassword } from "./use-action-password";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
export function ProgrammeWithdrawal({
  enrollment,
  onClose,
  onCompleted,
}: {
  enrollment: { id: string; enrolled_amount: number };
  onClose: () => void;
  onCompleted: () => void;
}) {
  const { requestPassword, passwordDialog } = useActionPassword();
  const [amount, setAmount] = useState(""),
    [reason, setReason] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const retry = useRef<{ signature: string; id: string } | null>(null);
  async function send() {
    if (busy) return;
    setBusy(true);
    setError("");
    const signature = JSON.stringify([enrollment.id, amount, reason]);
    if (retry.current?.signature !== signature)
      retry.current = { signature, id: crypto.randomUUID() };
    try {
      const password = await requestPassword(
        "Request " +
          memberMoney(Number(amount)) +
          " from your programme savings. Approval will credit your member wallet.",
      );
      if (!password) return;
      const r = await fetch("/api/member/programme-withdrawals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          password,
          enrollmentId: enrollment.id,
          amount: Number(amount),
          reason,
          requestId: retry.current.id,
        }),
      });
      const d = await r.json();
      if (!r.ok) throw Error(d.error);
      onCompleted();
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Withdrawal request could not be sent. Retry with the same details.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v && !busy) onClose();
      }}
    >
      {passwordDialog}
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Request programme withdrawal</DialogTitle>
          <DialogDescription>
            Your cooperative reviews the request against the programme’s
            maturity and lock-in terms. Approved funds return to your wallet.
          </DialogDescription>
        </DialogHeader>
        <p className="rounded-lg bg-muted p-3 text-sm">
          Available to request ·{" "}
          <strong>{memberMoney(enrollment.enrolled_amount)}</strong>
        </p>
        <Label htmlFor="programme-release-amount">Amount (NGN)</Label>
        <Input
          id="programme-release-amount"
          type="number"
          min="0.01"
          step="0.01"
          max={enrollment.enrolled_amount}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          disabled={busy}
        />
        <Label htmlFor="programme-release-reason">Reason</Label>
        <Textarea
          id="programme-release-reason"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          minLength={3}
          maxLength={500}
          disabled={busy}
        />
        {error && (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        )}
        <Button
          disabled={
            busy ||
            savingsAmount(amount) === null ||
            Number(amount) <= 0 ||
            Number(amount) > Number(enrollment.enrolled_amount) ||
            reason.trim().length < 3
          }
          onClick={send}
        >
          {busy ? "Submitting…" : "Send withdrawal request"}
        </Button>
      </DialogContent>
    </Dialog>
  );
}
