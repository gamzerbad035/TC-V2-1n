"use client";
import { useActionPassword } from "./use-action-password";
import { ProgrammeWithdrawal } from "./programme-withdrawal";
import { AutomaticSavings } from "./automatic-savings";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { savingsAmount } from "@/lib/savings-goal";
import { memberMoney } from "@/lib/member-dashboard";

interface Enrollment {
  id: string;
  program_id: string;
  enrolled_amount: number;
  target_amount: number | null;
  enrollment_status: string;
  enrollment_date: string;
  savings_programs: {
    program_name: string;
    minimum_contribution: number;
    maximum_contribution: number | null;
    is_active: boolean;
    lock_in_period_days: number;
  } | null;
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
  const [tab, setTab] = useState("available");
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
      !program.is_active ||
      selected.enrollment_status !== "active"
    ) {
      setError("This programme is not accepting contributions.");
      return;
    }
    if (
      contribution === null ||
      contribution < Number(program.minimum_contribution) ||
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
        "Confirm this savings programme contribution.",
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
    <div className="space-y-5">
      {passwordDialog}
      <div className="rounded-xl border bg-muted/20 p-4">
        <h2 className="font-semibold">Cooperative savings programmes</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Your cooperative sets the contribution limits, frequency, eligibility
          and release terms. Joining requires an explicit wallet contribution.
        </p>
        <p className="mt-3 text-sm">
          Programme savings:{" "}
          <strong>
            {enrollments && !loadError
              ? memberMoney(
                  enrollments.reduce(
                    (sum, row) => sum + Number(row.enrolled_amount),
                    0,
                  ),
                )
              : "Unavailable"}
          </strong>{" "}
          · Wallet:{" "}
          <strong>
            {walletAvailable ? memberMoney(walletBalance) : "Unavailable"}
          </strong>
        </p>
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
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="mb-4">
          <TabsTrigger value="available">Browse programmes</TabsTrigger>
          <TabsTrigger value="enrolled">My enrolments</TabsTrigger>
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
            enrollments.map((row) => (
              <Card key={row.id}>
                <CardHeader>
                  <CardTitle className="text-lg">
                    {row.savings_programs?.program_name ||
                      "Programme unavailable"}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <p>
                    Saved: <strong>{memberMoney(row.enrolled_amount)}</strong>
                    {row.target_amount !== null
                      ? " · Target: " + memberMoney(row.target_amount)
                      : ""}
                  </p>
                  {row.savings_programs && (
                    <p className="text-sm text-muted-foreground">
                      Contribution range:{" "}
                      {memberMoney(row.savings_programs.minimum_contribution)}
                      {row.savings_programs.maximum_contribution !== null
                        ? " – " +
                          memberMoney(row.savings_programs.maximum_contribution)
                        : " and above"}
                      . Lock-in: {row.savings_programs.lock_in_period_days || 0}{" "}
                      days. Contact your cooperative about programme releases.
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <AutomaticSavings
                      kind="programme"
                      target={row.id}
                      name={
                        row.savings_programs?.program_name ||
                        "Savings programme"
                      }
                    />
                    <Button
                      variant="outline"
                      disabled={Number(row.enrolled_amount) <= 0}
                      onClick={() => {
                        setWithdrawal(row);
                        setError("");
                      }}
                    >
                      Request withdrawal
                    </Button>
                  </div>
                  <Button
                    disabled={
                      !walletAvailable ||
                      !row.savings_programs?.is_active ||
                      row.enrollment_status !== "active"
                    }
                    onClick={() => {
                      requestKey.clear();
                      setSelected(row);
                      setAmount("");
                      setError("");
                    }}
                  >
                    Add contribution
                  </Button>
                </CardContent>
              </Card>
            ))}
        </TabsContent>
      </Tabs>
      {withdrawal && (
        <ProgrammeWithdrawal
          key={withdrawal.id}
          enrollment={withdrawal}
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
                min={selected?.savings_programs?.minimum_contribution || 0.01}
                max={
                  selected?.savings_programs?.maximum_contribution ?? undefined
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
