"use client";
import { useActionPassword } from "./use-action-password";
import { ProgrammeWithdrawal } from "./programme-withdrawal";
import { AutomaticSavings } from "./automatic-savings";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AvailableSavingsPrograms } from "./available-savings-programs";
import { useMemberRequestKey } from "@/lib/member-request-key";
import { releaseTime, programmeDate, intervals } from "@/lib/programme-terms";
import { savingsDay, savingsAmount } from "@/lib/savings-goal";
import { memberMoney } from "@/lib/member-dashboard";

interface Enrollment {
  id: string;
  program_id: string;
  enrolled_amount: number;
  target_amount: number | null;
  enrollment_status: string;
  enrollment_date: string;
  maturity_date: string | null;
  pending_amount: number;
  releases: {
    id: string;
    amount: number;
    status: string;
    created_at: string;
  }[];
  savings_programs: {
    maturity_date: string | null;
    auto_deduct_enabled: boolean;
    contribution_frequency: keyof typeof intervals;
    program_name: string;
    minimum_contribution: number;
    maximum_contribution: number | null;
    is_active: boolean;
    lock_in_period_days: number;
  } | null;
}
function remaining(row: Enrollment) {
  return row.target_amount
    ? Math.max(
        0,
        Math.round((row.target_amount - row.enrolled_amount) * 100) / 100,
      )
    : Infinity;
}
function available(row: Enrollment) {
  return Math.max(
    0,
    Math.round((row.enrolled_amount - (row.pending_amount || 0)) * 100) / 100,
  );
}
function canDeposit(row: Enrollment) {
  const end = programmeDate(
    row.maturity_date || row.savings_programs?.maturity_date,
  );
  return (
    row.savings_programs?.is_active &&
    (!end || end >= savingsDay()) &&
    remaining(row) > 0 &&
    row.enrollment_status === "active"
  );
}
interface Props {
  memberId: string;
  organizationId: string;
  walletBalance: number;
  initialProgramId?: string;
  walletAvailable?: boolean;
  onWalletUpdate?: () => void;
  memberBankDetails?: {
    bank_account_number?: string;
    bank_account_name?: string;
    bank_code?: string;
    bank_name?: string;
  };
}
export function MemberSavingsDashboard({
  memberId,
  organizationId,
  walletBalance,
  initialProgramId = "",
  walletAvailable = true,
  onWalletUpdate,
}: Props) {
  const { requestPassword, passwordDialog } = useActionPassword();
  const router = useRouter();
  const [tab, setTab] = useState(initialProgramId ? "available" : "");
  const [enrollments, setEnrollments] = useState<Enrollment[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [selected, setSelected] = useState<Enrollment | null>(null);
  const [amount, setAmount] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [withdrawal, setWithdrawal] = useState<Enrollment | null>(null);
  const [requestNotice, setRequestNotice] = useState("");
  const busy = useRef(false);
  const requestKey = useMemberRequestKey();
  const loadEnrollments = useCallback(async () => {
    setLoadError("");
    try {
      const response = await fetch(
        "/api/member/savings-enrollments?member_id=" +
          encodeURIComponent(memberId),
        { credentials: "include", cache: "no-store" },
      );
      if (response.status === 401) router.replace("/member/login");
      const data = await response.json();
      if (!response.ok || !Array.isArray(data))
        throw Error("Your enrolments could not be loaded.");
      setEnrollments(data);
    } catch {
      setLoadError(
        "Your programme enrolments could not be loaded. Please retry.",
      );
    }
  }, [memberId, router]);
  useEffect(() => {
    void loadEnrollments();
  }, [loadEnrollments]);
  const refresh = () => {
    void loadEnrollments();
    onWalletUpdate?.();
  };
  const contribute = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy.current || !selected) return;
    const contribution = savingsAmount(amount);
    const program = selected.savings_programs;
    if (!walletAvailable) {
      setError("Refresh your wallet balance before contributing.");
      return;
    }
    if (
      !program ||
      !canDeposit(selected) ||
      selected.enrollment_status !== "active"
    ) {
      setError("This programme is not accepting contributions.");
      return;
    }
    if (
      contribution === null ||
      contribution > remaining(selected) ||
      (contribution < Number(program.minimum_contribution) &&
        contribution !== remaining(selected)) ||
      (program.maximum_contribution !== null &&
        contribution > Number(program.maximum_contribution))
    ) {
      setError(
        "Enter an amount within the cooperative’s contribution limits, with at most two decimal places.",
      );
      return;
    }
    if (contribution > walletBalance) {
      setError("Insufficient wallet balance. Add money to your wallet first.");
      return;
    }
    busy.current = true;
    setPending(true);
    setError("");
    try {
      const password = await requestPassword(
        "Move " +
          memberMoney(contribution) +
          " from your wallet to " +
          program.program_name +
          ".",
      );
      if (!password) return;
      const response = await fetch("/api/member/savings-contributions", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": requestKey.get({
            enrollment: selected.id,
            amount: contribution,
          }),
        },
        body: JSON.stringify({
          password,
          enrollment_id: selected.id,
          member_id: memberId,
          program_id: selected.program_id,
          organization_id: organizationId,
          amount: contribution,
          payment_method: "wallet",
        }),
      });
      const data = await response.json();
      if (!response.ok)
        throw Error(data.error || "Contribution could not be completed.");
      requestKey.clear();
      setRequestNotice(
        memberMoney(contribution) + " added to " + program.program_name + ".",
      );
      setSelected(null);
      setAmount("");
      refresh();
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
    <div data-savings-flow="" className="space-y-5">
      {passwordDialog}

      <div className="grid gap-4 rounded-2xl bg-teal-950 p-5 text-white sm:grid-cols-2 sm:p-6">
        <div>
          <p className="text-sm text-teal-100">Programme savings</p>
          <p className="mt-2 break-words text-2xl font-semibold">
            {loadError
              ? "Unavailable"
              : enrollments
                ? memberMoney(
                    enrollments.reduce(
                      (sum, r) => sum + Number(r.enrolled_amount),
                      0,
                    ),
                  )
                : "…"}
          </p>
        </div>
        <div className="border-t border-white/20 pt-4 sm:border-l sm:border-t-0 sm:pl-6 sm:pt-0">
          <p className="text-sm text-teal-100">Available in wallet</p>
          <p className="mt-2 break-words text-2xl font-semibold">
            {walletAvailable ? memberMoney(walletBalance) : "Unavailable"}
          </p>
        </div>
      </div>
      {requestNotice && (
        <p
          role="status"
          className="rounded-xl border border-emerald-200 p-4 text-sm text-emerald-800"
        >
          {requestNotice}
        </p>
      )}
      {loadError && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 p-4 text-sm"
        >
          {loadError}
          <Button
            variant="outline"
            size="sm"
            className="ml-3"
            onClick={loadEnrollments}
          >
            Retry
          </Button>
        </div>
      )}
      <Tabs
        value={tab || (enrollments?.length ? "enrolled" : "available")}
        onValueChange={setTab}
      >
        <TabsList className="mb-4 grid h-11 w-full max-w-sm grid-cols-[1fr_1.4fr]">
          <TabsTrigger value="available">Explore</TabsTrigger>
          <TabsTrigger value="enrolled">My programmes</TabsTrigger>
        </TabsList>
        <TabsContent value="available">
          <AvailableSavingsPrograms
            memberId={memberId}
            organizationId={organizationId}
            walletBalance={walletBalance}
            walletAvailable={walletAvailable}
            initialProgramId={initialProgramId}
            onViewEnrollment={() => setTab("enrolled")}
            onEnrollmentSuccess={() => {
              refresh();
              setTab("enrolled");
            }}
          />
        </TabsContent>
        <TabsContent value="enrolled" className="space-y-4">
          {!enrollments && !loadError && (
            <p role="status">Loading your enrolments…</p>
          )}
          {enrollments && !loadError && enrollments.length === 0 && (
            <Card>
              <CardContent className="space-y-4 py-8 text-center">
                <p>You have not joined a savings programme yet.</p>
                <Button onClick={() => setTab("available")}>
                  Browse programmes
                </Button>
              </CardContent>
            </Card>
          )}
          {enrollments &&
            !loadError &&
            enrollments.map((row) => {
              const p = row.savings_programs,
                release = releaseTime(
                  row.enrollment_date,
                  Number(p?.lock_in_period_days),
                  row.maturity_date,
                );
              const locked = release > Date.now(),
                balance = available(row);
              return (
                <article
                  key={row.id}
                  className="space-y-4 rounded-2xl border bg-card p-5 shadow-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="break-words text-lg font-semibold">
                      {p?.program_name || "Programme unavailable"}
                    </h3>
                    <span className="rounded-full bg-teal-50 px-3 py-1 text-xs font-medium text-teal-900">
                      {remaining(row) === 0
                        ? "Target reached"
                        : canDeposit(row)
                          ? "Active"
                          : !p?.is_active
                            ? "Paused"
                            : "Matured"}
                    </span>
                  </div>
                  <div>
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <strong className="text-2xl tabular-nums">
                        {memberMoney(row.enrolled_amount)}
                      </strong>
                      {!!row.target_amount && (
                        <span className="text-sm text-muted-foreground">
                          Personal target · {memberMoney(row.target_amount)}
                        </span>
                      )}
                    </div>
                    {!!row.target_amount && (
                      <>
                        <progress
                          className="mt-2 h-2 w-full accent-teal-700"
                          aria-label="Personal savings progress"
                          max={row.target_amount}
                          value={row.enrolled_amount}
                        />
                        <p className="text-xs text-muted-foreground">
                          {memberMoney(remaining(row))} remaining
                        </p>
                      </>
                    )}
                  </div>
                  <div className="grid gap-4 rounded-xl bg-muted/50 p-4 text-sm sm:grid-cols-2">
                    {p && (
                      <div>
                        <p className="mb-1 text-muted-foreground">
                          Per contribution ·{" "}
                          {intervals[p.contribution_frequency]}
                        </p>
                        <strong>
                          {memberMoney(p.minimum_contribution)}
                          {p.maximum_contribution
                            ? " – " + memberMoney(p.maximum_contribution)
                            : " minimum"}
                        </strong>
                        {canDeposit(row) &&
                          remaining(row) < p.minimum_contribution && (
                            <p>Final payment · {memberMoney(remaining(row))}</p>
                          )}
                      </div>
                    )}
                    <div>
                      <p className="mb-1 text-muted-foreground">
                        {locked ? "Withdrawals from" : "Available to request"}
                      </p>
                      <strong>
                        {locked
                          ? new Date(release).toLocaleString("en-GB", {
                              dateStyle: "medium",
                              timeStyle: "short",
                              timeZone: "Africa/Lagos",
                            }) + " WAT"
                          : memberMoney(balance)}
                      </strong>
                      {row.pending_amount > 0 && (
                        <p>
                          {memberMoney(row.pending_amount)} awaiting approval
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      className="bg-teal-900 text-white hover:bg-teal-800"
                      disabled={!walletAvailable || !canDeposit(row)}
                      onClick={() => {
                        requestKey.clear();
                        setSelected(row);
                        setAmount(
                          p && remaining(row) < p.minimum_contribution
                            ? String(remaining(row))
                            : "",
                        );
                        setError("");
                      }}
                    >
                      Add contribution
                    </Button>
                    <Button
                      variant="outline"
                      disabled={!p || locked || balance <= 0}
                      onClick={() => {
                        setWithdrawal(row);
                        setError("");
                      }}
                    >
                      Request withdrawal
                    </Button>
                    {p?.auto_deduct_enabled && (
                      <AutomaticSavings
                        kind="programme"
                        target={row.id}
                        name={p.program_name}
                        allowedFrequency={
                          p.contribution_frequency === "flexible"
                            ? undefined
                            : p.contribution_frequency
                        }
                      />
                    )}
                  </div>
                  {!!row.releases?.length && (
                    <div className="border-t pt-4 text-sm">
                      <h4 className="mb-2 font-semibold">
                        Recent withdrawal requests
                      </h4>
                      {row.releases.map((r) => (
                        <div
                          key={r.id}
                          className="flex flex-wrap justify-between gap-2 py-1"
                        >
                          <span>
                            {programmeDate(r.created_at)} ·{" "}
                            {memberMoney(r.amount)}
                          </span>
                          <span className="capitalize">{r.status}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </article>
              );
            })}
        </TabsContent>
      </Tabs>
      {withdrawal && (
        <ProgrammeWithdrawal
          key={withdrawal.id}
          enrollment={{ ...withdrawal, enrolled_amount: available(withdrawal) }}
          onClose={() => setWithdrawal(null)}
          onCompleted={() => {
            setWithdrawal(null);
            setRequestNotice(
              "Withdrawal request submitted. Your cooperative will review it against the programme terms.",
            );
            refresh();
          }}
        />
      )}
      <Dialog
        open={Boolean(selected)}
        onOpenChange={(open) => {
          if (!open && !busy.current) setSelected(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Add to {selected?.savings_programs?.program_name}
            </DialogTitle>
            <DialogDescription>
              This moves money from your member wallet into this cooperative
              programme.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={contribute} className="space-y-4">
            <p className="text-sm">
              Available wallet balance:{" "}
              {walletAvailable ? memberMoney(walletBalance) : "Unavailable"}
            </p>
            <div className="space-y-2">
              <Label htmlFor="programme-contribution">
                Contribution amount (NGN)
              </Label>
              <Input
                id="programme-contribution"
                type="number"
                min={
                  selected
                    ? Math.min(
                        remaining(selected),
                        Number(
                          selected.savings_programs?.minimum_contribution,
                        ) || 0.01,
                      )
                    : 0.01
                }
                max={
                  selected
                    ? Math.min(
                        remaining(selected),
                        selected.savings_programs?.maximum_contribution ??
                          walletBalance,
                        walletBalance,
                      )
                    : undefined
                }
                step="0.01"
                inputMode="decimal"
                value={amount}
                disabled={pending}
                onChange={(event) => setAmount(event.target.value)}
                required
              />
            </div>
            {error && (
              <p role="alert" className="text-sm text-red-700">
                {error}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={pending}
                onClick={() => setSelected(null)}
              >
                Cancel
              </Button>
              <Button disabled={pending || !walletAvailable} type="submit">
                {pending ? "Contributing…" : "Confirm contribution"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
