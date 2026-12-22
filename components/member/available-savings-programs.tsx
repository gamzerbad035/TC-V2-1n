"use client";
import { SectionLoading } from "@/components/shared/page-loading";
import { useActionPassword } from "./use-action-password";

import { useState, useEffect, useRef } from "react";
import {
  formats,
  intervals,
  programmeDate,
  releaseText,
  releaseTime,
} from "@/lib/programme-terms";
import { memberMoney as money } from "@/lib/member-dashboard";
import { Wallet, Landmark } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { savingsAmount } from "@/lib/savings-goal";

interface SavingsProgram {
  id: string;
  program_name: string;
  description: string;
  contribution_frequency: string;
  minimum_contribution: number;
  maximum_contribution: number | null;
  interest_period?: string;
  interest_rate: number;
  program_duration_months: number;
  max_participants: number;
  current_participants: number;
  lock_in_period_days: number;
  program_type: keyof typeof formats;
  interest_calculation_method: string;
  maturity_date: string | null;
  auto_deduct_enabled: boolean;
  enrollment_start_date: string | null;
  enrollment_end_date: string | null;
  total_contributions_actual: number;
  isEnrolled: boolean;
  isFull: boolean;
  canJoin: boolean;
  spotsRemaining: number | null;
  status: string;
  created_at: string;
  total_contributions_target: number;
  total_contributions_current: number;
}

interface AvailableSavingsProgramsProps {
  memberId: string;
  organizationId: string;
  walletBalance: number;
  initialProgramId?: string;
  walletAvailable?: boolean;
  onViewEnrollment?: () => void;
  onEnrollmentSuccess: () => void;
}

export function AvailableSavingsPrograms({
  memberId,
  organizationId,
  walletBalance,
  onEnrollmentSuccess,
  initialProgramId = "",
  walletAvailable = true,
  onViewEnrollment,
}: AvailableSavingsProgramsProps) {
  const { requestPassword, passwordDialog } = useActionPassword();
  const [loadError, setLoadError] = useState("");
  const [offerError, setOfferError] = useState("");
  const handledOffer = useRef("");
  const busy = useRef(false);
  const [programs, setPrograms] = useState<SavingsProgram[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedProgram, setSelectedProgram] = useState<SavingsProgram | null>(
    null,
  );
  const [enrollDialogOpen, setEnrollDialogOpen] = useState(false);
  const [detailsDialogOpen, setDetailsDialogOpen] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [enrollmentAmount, setEnrollmentAmount] = useState("");
  const [targetAmount, setTargetAmount] = useState("");

  useEffect(() => {
    fetchPrograms();
  }, []);

  const fetchPrograms = async () => {
    setLoadError("");
    setLoading(true);
    try {
      const res = await fetch("/api/member/savings-programs/available", {
        credentials: "include",
        cache: "no-store",
      });
      if (res.status === 401) {
        window.location.assign("/member/login");
        return;
      }
      const data = await res.json();
      if (!res.ok || !Array.isArray(data))
        throw Error("Programmes unavailable");
      setPrograms(data);
    } catch {
      setLoadError(
        "Your cooperative’s savings programmes could not be loaded. Please retry.",
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (
      loading ||
      loadError ||
      !initialProgramId ||
      handledOffer.current === initialProgramId
    )
      return;
    handledOffer.current = initialProgramId;
    const program = programs.find((row) => row.id === initialProgramId);
    if (!program) {
      setOfferError(
        "This programme is no longer available to join. Browse your cooperative’s current programmes below.",
      );
      return;
    }
    setOfferError("");
    setSelectedProgram(program);
    setDetailsDialogOpen(true);
  }, [loading, loadError, programs, initialProgramId]);

  const openEnrollDialog = (program: SavingsProgram) => {
    setSelectedProgram(program);
    setEnrollmentAmount(program.minimum_contribution?.toString() || "");
    setTargetAmount("");
    setDetailsDialogOpen(false);
    setEnrollDialogOpen(true);
  };

  const openDetailsDialog = (program: SavingsProgram) => {
    setSelectedProgram(program);
    setDetailsDialogOpen(true);
  };

  const handleEnroll = async () => {
    if (busy.current) return;
    if (!walletAvailable) {
      toast.error("Refresh your wallet before joining a programme.");
      return;
    }
    if (!selectedProgram?.canJoin) {
      toast.error("This programme is not accepting new enrolments.");
      return;
    }
    if (!selectedProgram || !enrollmentAmount) {
      toast.error("Please enter a contribution amount");
      return;
    }

    const amount = savingsAmount(enrollmentAmount);
    if (amount === null) {
      toast.error("Please enter a valid amount");
      return;
    }

    if (
      selectedProgram.minimum_contribution &&
      amount < selectedProgram.minimum_contribution
    ) {
      toast.error(
        `Minimum contribution is ₦${selectedProgram.minimum_contribution.toLocaleString()}`,
      );
      return;
    }

    if (
      selectedProgram.maximum_contribution &&
      amount > selectedProgram.maximum_contribution
    ) {
      toast.error(
        `Maximum contribution is ₦${selectedProgram.maximum_contribution.toLocaleString()}`,
      );
      return;
    }

    if (amount > walletBalance) {
      toast.error("Insufficient wallet balance");
      return;
    }

    const target = targetAmount ? savingsAmount(targetAmount) : null;
    if (targetAmount && (target === null || target < amount)) {
      toast.error(
        "Your personal target must be at least the initial contribution.",
      );
      return;
    }
    busy.current = true;
    setProcessing(true);
    try {
      const password = await requestPassword(
        "Join " +
          selectedProgram.program_name +
          " and pay " +
          money(amount) +
          " from your wallet.",
      );
      if (!password) return;
      const res = await fetch("/api/member/savings-enrollments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          password,
          program_id: selectedProgram.id,
          member_id: memberId,
          organization_id: organizationId,
          enrolled_amount: amount,
          target_amount: target,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        console.error("[v0] Enrollment failed:", data.error);
        toast.error(data.error || "Failed to enroll");
        return;
      }
      toast.success(
        data.replayed
          ? "You already joined this programme. No further payment was taken."
          : "Programme joined. Your first contribution is recorded.",
      );
      setEnrollDialogOpen(false);
      setEnrollmentAmount("");
      setTargetAmount("");
      fetchPrograms();
      onEnrollmentSuccess();
    } catch (error) {
      console.error("[v0] Enrollment error:", error);
      toast.error("An error occurred");
    } finally {
      busy.current = false;
      setProcessing(false);
    }
  };

  const current = selectedProgram;
  const amount = savingsAmount(enrollmentAmount);
  const validTarget =
    !targetAmount || (!!amount && (savingsAmount(targetAmount) ?? 0) >= amount);
  const valid =
    !!current &&
    walletAvailable &&
    amount !== null &&
    amount >= current.minimum_contribution &&
    (!current.maximum_contribution || amount <= current.maximum_contribution) &&
    amount <= walletBalance &&
    validTarget;
  const limits = (p: SavingsProgram) =>
    money(+p.minimum_contribution) +
    (p.maximum_contribution
      ? " – " + money(+p.maximum_contribution)
      : " minimum");
  const frequency = (p: SavingsProgram) =>
    intervals[p.contribution_frequency as keyof typeof intervals];
  function terms(p: SavingsProgram) {
    const t = releaseTime(
      new Date().toISOString(),
      +p.lock_in_period_days,
      p.maturity_date,
    );
    return (
      <dl className="divide-y text-sm">
        {[
          ["Per contribution", limits(p)],
          ["Suggested frequency", frequency(p)],
          [
            "Group target",
            p.total_contributions_target
              ? money(p.total_contributions_target)
              : "None",
          ],
          ["Withdrawal rule", releaseText(p)],
          ...(t > Date.now() && p.canJoin
            ? [
                [
                  "If you join now",
                  "From " +
                    new Date(t).toLocaleString("en-GB", {
                      dateStyle: "medium",
                      timeStyle: "short",
                      timeZone: "Africa/Lagos",
                    }) +
                    " WAT",
                ],
              ]
            : []),
          [
            "Automatic contributions",
            p.auto_deduct_enabled ? "Optional after joining" : "Off",
          ],
          ...(p.interest_rate > 0
            ? [
                [
                  "Interest",
                  p.interest_rate +
                    "% " +
                    p.interest_calculation_method +
                    " · " +
                    p.interest_period +
                    " (handled separately by the cooperative)",
                ],
              ]
            : []),
          [
            "Enrolment closes",
            programmeDate(p.enrollment_end_date) || "No closing date",
          ],
        ].map(([k, v]) => (
          <div key={k} className="flex flex-wrap justify-between gap-2 py-2.5">
            <dt className="text-muted-foreground">{k}</dt>
            <dd className="ml-auto text-right font-medium">{v}</dd>
          </div>
        ))}
      </dl>
    );
  }
  if (loading) return <SectionLoading label="Finding savings programmes" />;
  if (loadError)
    return (
      <div role="alert">
        {loadError}{" "}
        <Button variant="outline" onClick={fetchPrograms}>
          Retry
        </Button>
      </div>
    );
  return (
    <div className="space-y-4">
      {offerError && <p role="alert">{offerError}</p>}
      {!programs.length && (
        <div className="rounded-2xl border border-dashed px-5 py-12 text-center">
          <Landmark className="mx-auto mb-3 text-blue-700" />
          <h3 className="font-semibold">No programmes available yet</h3>
          <p className="mt-2 text-sm text-muted-foreground">
            Your cooperative’s next programme will appear here. You can still
            save towards a personal goal.
          </p>
        </div>
      )}
      <div className="grid gap-4 xl:grid-cols-2">
        {programs.map((p) => (
          <article
            key={p.id}
            className="flex min-w-0 flex-col gap-4 rounded-2xl border bg-card p-5 shadow-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-blue-800">
              <span>{formats[p.program_type]}</span>
              <span className="rounded-full bg-blue-50 px-3 py-1">
                {p.isEnrolled
                  ? "Joined"
                  : p.status === "Scheduled"
                    ? "Opens " + programmeDate(p.enrollment_start_date)
                    : p.status}
              </span>
            </div>
            <div>
              <h3 className="break-words text-lg font-semibold">
                {p.program_name}
              </h3>
              {p.description && (
                <p className="mt-1 line-clamp-2 break-words text-sm leading-6 text-muted-foreground">
                  {p.description}
                </p>
              )}
            </div>
            <div className="mt-auto space-y-3 rounded-xl bg-muted/50 p-4 text-sm">
              <div className="flex flex-wrap justify-between gap-2">
                <span>Per contribution</span>
                <strong>{limits(p)}</strong>
              </div>
              <div className="flex flex-wrap justify-between gap-2">
                <span>Frequency</span>
                <strong>{frequency(p)}</strong>
              </div>
              <div className="flex flex-wrap justify-between gap-2">
                <span>Withdrawals</span>
                <strong>{releaseText(p)}</strong>
              </div>
            </div>
            {p.total_contributions_target > 0 && (
              <div className="text-xs">
                Group progress · {money(+p.total_contributions_actual)} of{" "}
                {money(+p.total_contributions_target)}
                <progress
                  className="mt-2 h-2 w-full accent-blue-700"
                  aria-label="Group progress"
                  value={p.total_contributions_actual}
                  max={p.total_contributions_target}
                />
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-muted-foreground">
                {p.spotsRemaining !== null
                  ? p.spotsRemaining + " places left"
                  : p.current_participants + " enrolled"}
              </span>
              <Button
                className="bg-blue-700 text-white hover:bg-blue-800"
                onClick={() =>
                  p.isEnrolled ? onViewEnrollment?.() : openDetailsDialog(p)
                }
              >
                {p.isEnrolled
                  ? "View savings"
                  : p.canJoin
                    ? "Review and join"
                    : "View details"}
              </Button>
            </div>
          </article>
        ))}
      </div>
      <Dialog
        open={detailsDialogOpen || enrollDialogOpen}
        onOpenChange={(v) => {
          if (!v && !busy.current) {
            setDetailsDialogOpen(false);
            setEnrollDialogOpen(false);
          }
        }}
      >
        {current && (
          <DialogContent className="max-h-[90dvh] w-[calc(100vw-2rem)] overflow-y-auto p-4 sm:p-6">
            <DialogHeader>
              <DialogTitle className="break-words pr-5">
                {current.program_name}
              </DialogTitle>
              <DialogDescription className="whitespace-pre-line break-words">
                {enrollDialogOpen
                  ? "Your first contribution comes from your wallet."
                  : current.description || "Check the terms before joining."}
              </DialogDescription>
            </DialogHeader>
            {enrollDialogOpen ? (
              <>
                <div className="space-y-2">
                  <Label htmlFor="initial">First contribution (₦)</Label>
                  <Input
                    id="initial"
                    inputMode="decimal"
                    value={enrollmentAmount}
                    disabled={processing}
                    onChange={(e) => setEnrollmentAmount(e.target.value)}
                  />
                  <p className="text-xs text-muted-foreground">
                    {limits(current)} per deposit
                  </p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="target">Personal target (₦) · optional</Label>
                  <Input
                    id="target"
                    placeholder="No personal limit"
                    inputMode="decimal"
                    disabled={processing}
                    value={targetAmount}
                    onChange={(e) => setTargetAmount(e.target.value)}
                  />
                  <p className="text-xs text-muted-foreground">
                    Deposits stop when you reach this amount.
                  </p>
                </div>
                <div
                  className="space-y-2 rounded-xl bg-blue-50 p-4 text-sm text-blue-950"
                  aria-live="polite"
                >
                  <p className="flex flex-wrap items-center gap-2">
                    <Wallet size={16} /> Wallet balance{" "}
                    <strong className="ml-auto">
                      {walletAvailable ? money(walletBalance) : "Unavailable"}
                    </strong>
                  </p>
                  {valid ? (
                    <p className="flex flex-wrap justify-between">
                      Balance after payment{" "}
                      <strong>{money(walletBalance - amount!)}</strong>
                    </p>
                  ) : (
                    <p role="alert">
                      {!walletAvailable
                        ? "Refresh your wallet to continue."
                        : amount && amount > walletBalance
                          ? "Add money to your wallet before joining."
                          : !validTarget
                            ? "Your target must cover the first contribution."
                            : "Enter an amount within the contribution limits."}
                    </p>
                  )}
                  <p>Withdrawals · {releaseText(current)}</p>
                </div>
                <div className="flex flex-wrap justify-end gap-2">
                  <Button
                    disabled={processing}
                    variant="outline"
                    onClick={() => {
                      setEnrollDialogOpen(false);
                      setDetailsDialogOpen(true);
                    }}
                  >
                    Back
                  </Button>
                  <Button
                    disabled={!valid || processing}
                    onClick={handleEnroll}
                  >
                    {processing
                      ? "Confirming…"
                      : "Join and pay" + (valid ? " " + money(amount!) : "")}
                  </Button>
                </div>
              </>
            ) : (
              <>
                {terms(current)}
                <p className="text-sm text-muted-foreground">
                  Your cooperative reviews withdrawals. Approved funds return to
                  your wallet.
                </p>
                {current.isEnrolled ? (
                  <Button onClick={onViewEnrollment}>View savings</Button>
                ) : (
                  <Button
                    disabled={!current.canJoin || !walletAvailable}
                    onClick={() => openEnrollDialog(current)}
                  >
                    {current.canJoin
                      ? walletAvailable
                        ? "Choose contribution"
                        : "Wallet unavailable"
                      : "Enrolment unavailable"}
                  </Button>
                )}
              </>
            )}
          </DialogContent>
        )}
      </Dialog>
      {passwordDialog}
    </div>
  );
}
