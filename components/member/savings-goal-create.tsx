"use client";
import { useRef, useState } from "react";
import { Plus, Loader2 } from "lucide-react";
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
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  normalizeSavingsGoal,
  savingsDay,
  savingsReleaseTerms,
} from "@/lib/savings-goal";
import { useMemberRequestKey } from "@/lib/member-request-key";
import { toast } from "sonner";

const empty = {
  name: "",
  description: "",
  targetAmount: "",
  withdrawalDate: "",
};
export function SavingsGoalCreate({ onCreated }: { onCreated: () => void }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(empty);
  const [rule, setRule] = useState("flexible");
  const [review, setReview] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const submitting = useRef(false);
  const key = useMemberRequestKey();
  const locked = rule === "target" || rule === "both";
  const dated = rule === "date" || rule === "both";
  const payload = {
    ...form,
    withdrawalDate: dated ? form.withdrawalDate : null,
    lockUntilTarget: locked,
  };
  const terms = savingsReleaseTerms(
    locked,
    dated ? form.withdrawalDate || null : null,
  );
  const validate = () => {
    try {
      const goal = normalizeSavingsGoal(payload);
      if (dated && !goal.withdrawal_date)
        throw Error("Choose your withdrawal date.");
      if (goal.withdrawal_date && goal.withdrawal_date < savingsDay())
        throw Error("The withdrawal date cannot be in the past.");
      setError("");
      return goal;
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Check the goal details.",
      );
      return null;
    }
  };
  const create = async () => {
    if (submitting.current || !accepted || !validate()) return;
    submitting.current = true;
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/member/savings", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": key.get(payload),
        },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok)
        throw Error(
          data.error ||
            "Your goal could not be saved. Retry with the same details.",
        );
      key.clear();
      setOpen(false);
      setForm(empty);
      setRule("flexible");
      setReview(false);
      setAccepted(false);
      toast.success("Goal created. Use Add money to fund it from your wallet.");
      onCreated();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Connection interrupted. Retry with the same details.",
      );
    } finally {
      submitting.current = false;
      setPending(false);
    }
  };
  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (submitting.current) return;
        setOpen(value);
        // Keep the draft and reference so an interrupted request can be retried safely.
        setError("");
      }}
    >
      <DialogTrigger asChild>
        <Button>
          <Plus className="mr-2 h-4 w-4" />
          Create savings goal
        </Button>
      </DialogTrigger>
      <DialogContent
        className="max-h-[90vh] overflow-y-auto sm:max-w-lg"
        onEscapeKeyDown={(event) => {
          if (pending) event.preventDefault();
        }}
        onInteractOutside={(event) => {
          if (pending) event.preventDefault();
        }}
      >
        <DialogHeader>
          <DialogTitle>
            {review
              ? "Review your savings goal"
              : "Create a personal savings goal"}
          </DialogTitle>
          <DialogDescription>
            {review
              ? "Check your target and withdrawal rules before confirming."
              : "Personal goals are separate from your cooperative’s savings programmes."}
          </DialogDescription>
        </DialogHeader>
        {review ? (
          <div className="space-y-4 py-2">
            <dl className="space-y-3 rounded-xl border bg-muted/30 p-4 text-sm">
              <div>
                <dt className="text-muted-foreground">Goal</dt>
                <dd className="font-medium break-words">{form.name.trim()}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Target</dt>
                <dd className="font-semibold">
                  {new Intl.NumberFormat("en-NG", {
                    style: "currency",
                    currency: "NGN",
                  }).format(Number(form.targetAmount))}
                </dd>
              </div>
              {form.description.trim() && (
                <div>
                  <dt className="text-muted-foreground">Description</dt>
                  <dd className="break-words">{form.description.trim()}</dd>
                </div>
              )}
              {dated && (
                <div>
                  <dt className="text-muted-foreground">Withdrawal date</dt>
                  <dd>{form.withdrawalDate}</dd>
                </div>
              )}
              <div>
                <dt className="text-muted-foreground">Withdrawal rules</dt>
                <dd className="mt-1">{terms}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Starting balance</dt>
                <dd>₦0.00 — no money moves when this goal is created.</dd>
              </div>
            </dl>
            <p className="text-xs leading-5 text-muted-foreground">
              Add money manually from your wallet after creation. Releases go
              back to your member wallet. Early release from a locked goal
              requires cooperative approval; pending release requests reserve
              the requested amount.
            </p>
            <label className="flex items-start gap-3 text-sm">
              <input
                type="checkbox"
                className="mt-1"
                checked={accepted}
                disabled={pending}
                onChange={(event) => setAccepted(event.target.checked)}
              />
              <span>
                I understand the withdrawal rules and want to create this goal.
              </span>
            </label>
          </div>
        ) : (
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="goal-name">Goal name</Label>
              <Input
                id="goal-name"
                maxLength={100}
                value={form.name}
                onChange={(event) =>
                  setForm({ ...form, name: event.target.value })
                }
                placeholder="e.g. Emergency fund"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="goal-target">Target amount (NGN)</Label>
              <Input
                id="goal-target"
                type="number"
                min="0.01"
                step="0.01"
                inputMode="decimal"
                value={form.targetAmount}
                onChange={(event) =>
                  setForm({ ...form, targetAmount: event.target.value })
                }
                placeholder="0.00"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="goal-description">Description (optional)</Label>
              <Textarea
                id="goal-description"
                maxLength={500}
                rows={2}
                value={form.description}
                onChange={(event) =>
                  setForm({ ...form, description: event.target.value })
                }
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="goal-rule">When can I withdraw?</Label>
              <select
                id="goal-rule"
                value={rule}
                onChange={(event) => setRule(event.target.value)}
                className="w-full rounded-md border bg-background px-3 py-2 text-sm"
              >
                <option value="flexible">
                  Flexible — no target or date lock
                </option>
                <option value="target">After reaching my target</option>
                <option value="date">From a chosen date</option>
                <option value="both">
                  After reaching my target and the chosen date
                </option>
              </select>
              <p className="text-xs text-muted-foreground">{terms}</p>
            </div>
            {dated && (
              <div className="space-y-2">
                <Label htmlFor="goal-date">Earliest withdrawal date</Label>
                <Input
                  id="goal-date"
                  type="date"
                  value={form.withdrawalDate}
                  onChange={(event) =>
                    setForm({ ...form, withdrawalDate: event.target.value })
                  }
                />
                <p className="text-xs text-muted-foreground">
                  This date restricts withdrawals; it is not just a reminder.
                  Date locks expire at 01:00 WAT on the selected date.
                </p>
              </div>
            )}
            <div className="rounded-xl bg-blue-50 p-3 text-sm text-blue-950">
              Create your goal first, then choose how much to move from your
              wallet. Scheduled deductions are not available.
            </div>
          </div>
        )}
        {error && (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        )}
        <DialogFooter className="gap-2">
          {review ? (
            <>
              <Button
                variant="outline"
                disabled={pending}
                onClick={() => {
                  setReview(false);
                  setAccepted(false);
                  setError("");
                }}
              >
                Edit details
              </Button>
              <Button disabled={pending || !accepted} onClick={create}>
                {pending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {pending ? "Creating…" : "Confirm goal"}
              </Button>
            </>
          ) : (
            <>
              <Button variant="outline" onClick={() => setOpen(false)}>
                Close
              </Button>
              <Button
                onClick={() => {
                  if (validate()) {
                    setReview(true);
                    setAccepted(false);
                  }
                }}
              >
                Review goal
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
