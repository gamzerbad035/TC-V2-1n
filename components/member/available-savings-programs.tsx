"use client";
import { useActionPassword } from "./use-action-password";

import { useState, useEffect, useRef } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CardFooter,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Separator } from "@/components/ui/separator";
import {
  PiggyBank,
  Users,
  Target,
  Calendar,
  TrendingUp,
  Lock,
  Unlock,
  CheckCircle2,
  Percent,
  Loader2,
  AlertCircle,
  Clock,
  Info,
  DollarSign,
} from "lucide-react";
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
  maturity_benefits: string;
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
        "Join this programme and pay the initial contribution from your wallet.",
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
      toast.success("Successfully enrolled in savings program!");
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

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency: "NGN",
    }).format(amount || 0);
  };

  const getFrequencyBadgeColor = (frequency: string) => {
    switch ((frequency || "").toLowerCase()) {
      case "daily":
        return "bg-blue-100 text-blue-800";
      case "weekly":
        return "bg-green-100 text-green-800";
      case "monthly":
        return "bg-purple-100 text-purple-800";
      default:
        return "bg-gray-100 text-gray-800";
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (loadError)
    return (
      <Alert variant="destructive">
        <AlertDescription>
          {loadError}{" "}
          <Button variant="outline" size="sm" onClick={fetchPrograms}>
            Retry
          </Button>
        </AlertDescription>
      </Alert>
    );

  if (programs.length === 0) {
    return (
      <Card className="border-dashed">
        <CardContent className="text-center py-12">
          <PiggyBank className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
          <h3 className="text-lg font-medium mb-2">No Programs Available</h3>
          <p className="text-sm text-muted-foreground">
            {offerError ||
              "Your cooperative has no programmes open for enrolment at the moment."}
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {passwordDialog}
      {offerError && (
        <Alert>
          <AlertDescription>{offerError}</AlertDescription>
        </Alert>
      )}
      {!walletAvailable && (
        <Alert>
          <AlertDescription>
            Wallet balance is unavailable. Refresh your wallet before joining a
            programme.
          </AlertDescription>
        </Alert>
      )}
      {/* Header */}
      <div>
        <h2 className="text-xl font-semibold flex items-center gap-2">
          <PiggyBank className="h-5 w-5 text-[#0055E7]" />
          Available Savings Programs
        </h2>
        <p className="text-sm text-muted-foreground">
          Browse and join savings programs from your cooperative
        </p>
      </div>

      {/* Programs Grid */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {programs.map((program) => (
          <Card
            key={program.id}
            className={`relative ${program.isEnrolled ? "border-green-200 bg-green-50/30" : ""} ${
              program.isFull ? "opacity-75" : ""
            }`}
          >
            <CardHeader className="pb-3">
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <CardTitle className="text-lg">
                    {program.program_name}
                  </CardTitle>
                  <CardDescription className="mt-1 line-clamp-2">
                    {program.description}
                  </CardDescription>
                </div>
                {program.isEnrolled && (
                  <Badge variant="default" className="bg-green-600 ml-2">
                    <CheckCircle2 className="h-3 w-3 mr-1" />
                    Enrolled
                  </Badge>
                )}
                {program.isFull && !program.isEnrolled && (
                  <Badge variant="secondary" className="ml-2">
                    Full
                  </Badge>
                )}
              </div>
            </CardHeader>

            <CardContent className="space-y-3">
              {/* Contribution Details */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground flex items-center gap-1">
                    <DollarSign className="h-3.5 w-3.5" />
                    Contribution
                  </span>
                  <Badge
                    className={getFrequencyBadgeColor(
                      program.contribution_frequency,
                    )}
                  >
                    {program.contribution_frequency}
                  </Badge>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Min - Max</span>
                  <span className="font-medium">
                    {formatCurrency(program.minimum_contribution)} -{" "}
                    {program.maximum_contribution === null
                      ? "No maximum"
                      : formatCurrency(program.maximum_contribution)}
                  </span>
                </div>
              </div>

              <Separator />

              {/* Key Features */}
              <div className="space-y-2">
                {program.interest_rate > 0 && (
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground flex items-center gap-1">
                      <Percent className="h-3.5 w-3.5" />
                      Interest Rate
                    </span>
                    <span className="font-medium text-green-600">
                      {program.interest_rate}%{" "}
                      {program.interest_period || "as set by your cooperative"}
                    </span>
                  </div>
                )}

                {program.program_duration_months > 0 && (
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5" />
                      Duration
                    </span>
                    <span className="font-medium">
                      {program.program_duration_months} months
                    </span>
                  </div>
                )}

                {program.lock_in_period_days > 0 && (
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground flex items-center gap-1">
                      <Lock className="h-3.5 w-3.5" />
                      Lock-in Period
                    </span>
                    <span className="font-medium">
                      {program.lock_in_period_days} days
                    </span>
                  </div>
                )}

                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground flex items-center gap-1">
                    <Users className="h-3.5 w-3.5" />
                    Participants
                  </span>
                  <span className="font-medium">
                    {program.current_participants || 0}
                    {program.max_participants
                      ? ` / ${program.max_participants}`
                      : ""}
                  </span>
                </div>

                {program.spotsRemaining !== null &&
                  program.spotsRemaining <= 5 &&
                  program.spotsRemaining > 0 && (
                    <Alert className="py-2">
                      <AlertCircle className="h-3.5 w-3.5" />
                      <AlertDescription className="text-xs">
                        Only {program.spotsRemaining} spot
                        {program.spotsRemaining !== 1 ? "s" : ""} remaining!
                      </AlertDescription>
                    </Alert>
                  )}
              </div>

              {/* Progress Bar */}
              {program.total_contributions_target > 0 && (
                <div className="space-y-1">
                  <div className="flex justify-between text-xs text-muted-foreground">
                    <span>Total Contributions</span>
                    <span>
                      {formatCurrency(program.total_contributions_current || 0)}{" "}
                      / {formatCurrency(program.total_contributions_target)}
                    </span>
                  </div>
                  <Progress
                    value={
                      ((program.total_contributions_current || 0) /
                        program.total_contributions_target) *
                      100
                    }
                    className="h-1.5"
                  />
                </div>
              )}
            </CardContent>

            <CardFooter className="flex gap-2 pt-0">
              <Button
                size="sm"
                variant="outline"
                onClick={() => openDetailsDialog(program)}
                className="flex-1"
              >
                <Info className="h-3.5 w-3.5 mr-1" />
                Details
              </Button>
              {program.isEnrolled && onViewEnrollment && (
                <Button size="sm" onClick={onViewEnrollment}>
                  My enrolments
                </Button>
              )}
              {program.canJoin && (
                <Button
                  size="sm"
                  onClick={() => openEnrollDialog(program)}
                  disabled={!walletAvailable}
                  className="flex-1 bg-[#0055E7] hover:bg-[#0044B8]"
                >
                  <Target className="h-3.5 w-3.5 mr-1" />
                  Join Program
                </Button>
              )}
            </CardFooter>
          </Card>
        ))}
      </div>

      {/* Enrollment Dialog */}
      <Dialog
        open={enrollDialogOpen}
        onOpenChange={(value) => {
          if (!busy.current) setEnrollDialogOpen(value);
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Join Savings Program</DialogTitle>
            <DialogDescription>
              Enter your initial contribution to join{" "}
              {selectedProgram?.program_name}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            {/* Program Summary */}
            <div className="bg-blue-50 p-3 rounded-lg space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Frequency</span>
                <span className="font-medium">
                  {selectedProgram?.contribution_frequency}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">
                  Contribution Range
                </span>
                <span className="font-medium">
                  {formatCurrency(selectedProgram?.minimum_contribution || 0)} -{" "}
                  {selectedProgram?.maximum_contribution == null
                    ? "No maximum"
                    : formatCurrency(selectedProgram.maximum_contribution)}
                </span>
              </div>
              {(selectedProgram?.interest_rate ?? 0) > 0 && (
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Interest Rate</span>
                  <span className="font-medium text-green-600">
                    {selectedProgram?.interest_rate ?? 0}%{" "}
                    {selectedProgram?.interest_period ||
                      "as set by your cooperative"}
                  </span>
                </div>
              )}
            </div>

            {/* Wallet Balance */}
            <Alert>
              <Info className="h-4 w-4" />
              <AlertTitle>Wallet Balance</AlertTitle>
              <AlertDescription className="text-lg font-semibold text-foreground">
                {formatCurrency(walletBalance)}
              </AlertDescription>
            </Alert>

            {/* Enrollment Amount */}
            <div className="space-y-2">
              <Label htmlFor="enrollment_amount">
                Initial Contribution Amount (₦) *
              </Label>
              <Input
                id="enrollment_amount"
                type="number"
                placeholder={`Min: ${selectedProgram?.minimum_contribution || 0}`}
                value={enrollmentAmount}
                onChange={(e) => setEnrollmentAmount(e.target.value)}
                min={selectedProgram?.minimum_contribution || 0}
                max={selectedProgram?.maximum_contribution || undefined}
              />
              <p className="text-xs text-muted-foreground">
                This amount will be deducted from your wallet immediately
              </p>
            </div>

            {/* Optional Target Amount */}
            <div className="space-y-2">
              <Label htmlFor="target_amount">
                Personal Target Amount (Optional)
              </Label>
              <Input
                id="target_amount"
                type="number"
                placeholder="Set your personal savings goal"
                value={targetAmount}
                onChange={(e) => setTargetAmount(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Set a personal goal for this program
              </p>
            </div>

            {/* Lock-in Warning */}
            {(selectedProgram?.lock_in_period_days ?? 0) > 0 && (
              <Alert>
                <Lock className="h-4 w-4" />
                <AlertTitle>Lock-in Period</AlertTitle>
                <AlertDescription className="text-sm">
                  Your contributions will be locked for{" "}
                  {selectedProgram?.lock_in_period_days ?? 0} days from
                  enrollment. Contact your cooperative for its release terms;
                  early access is not guaranteed.
                </AlertDescription>
              </Alert>
            )}
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              disabled={processing}
              onClick={() => setEnrollDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              onClick={handleEnroll}
              disabled={processing || !enrollmentAmount || !walletAvailable}
              className="bg-[#0055E7] hover:bg-[#0044B8]"
            >
              {processing ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : (
                <CheckCircle2 className="h-4 w-4 mr-2" />
              )}
              Confirm Enrollment
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Details Dialog */}
      <Dialog open={detailsDialogOpen} onOpenChange={setDetailsDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {selectedProgram?.program_name}
              {selectedProgram?.isEnrolled && (
                <Badge variant="default" className="bg-green-600">
                  <CheckCircle2 className="h-3 w-3 mr-1" />
                  Enrolled
                </Badge>
              )}
            </DialogTitle>
            <DialogDescription>
              {selectedProgram?.description}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-6 py-4">
            {/* Contribution Details */}
            <div>
              <h3 className="font-semibold mb-3 flex items-center gap-2">
                <DollarSign className="h-4 w-4" />
                Contribution Details
              </h3>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <p className="text-sm text-muted-foreground">Frequency</p>
                  <p className="font-medium">
                    {selectedProgram?.contribution_frequency}
                  </p>
                </div>
                <div className="space-y-1">
                  <p className="text-sm text-muted-foreground">
                    Minimum Amount
                  </p>
                  <p className="font-medium">
                    {formatCurrency(selectedProgram?.minimum_contribution || 0)}
                  </p>
                </div>
                <div className="space-y-1">
                  <p className="text-sm text-muted-foreground">
                    Maximum Amount
                  </p>
                  <p className="font-medium">
                    {selectedProgram?.maximum_contribution == null
                      ? "No maximum"
                      : formatCurrency(selectedProgram.maximum_contribution)}
                  </p>
                </div>
                {(selectedProgram?.interest_rate ?? 0) > 0 && (
                  <div className="space-y-1">
                    <p className="text-sm text-muted-foreground">
                      Interest Rate
                    </p>
                    <p className="font-medium text-green-600">
                      {selectedProgram?.interest_rate}%{" "}
                      {selectedProgram?.interest_period ||
                        "as set by your cooperative"}
                    </p>
                  </div>
                )}
              </div>
            </div>

            <Separator />

            {/* Program Terms */}
            <div>
              <h3 className="font-semibold mb-3 flex items-center gap-2">
                <Calendar className="h-4 w-4" />
                Program Terms
              </h3>
              <div className="grid grid-cols-2 gap-4">
                {(selectedProgram?.program_duration_months ?? 0) > 0 && (
                  <div className="space-y-1">
                    <p className="text-sm text-muted-foreground">
                      Program Duration
                    </p>
                    <p className="font-medium">
                      {selectedProgram?.program_duration_months ?? 0} months
                    </p>
                  </div>
                )}
                {(selectedProgram?.lock_in_period_days ?? 0) > 0 && (
                  <div className="space-y-1">
                    <p className="text-sm text-muted-foreground">
                      Lock-in Period
                    </p>
                    <p className="font-medium">
                      {selectedProgram?.lock_in_period_days ?? 0} days
                    </p>
                  </div>
                )}
              </div>
            </div>

            <Separator />

            {/* Participation Info */}
            <div>
              <h3 className="font-semibold mb-3 flex items-center gap-2">
                <Users className="h-4 w-4" />
                Participation
              </h3>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <p className="text-sm text-muted-foreground">
                    Current Participants
                  </p>
                  <p className="font-medium">
                    {selectedProgram?.current_participants || 0}
                  </p>
                </div>
                {(selectedProgram?.max_participants ?? 0) > 0 && (
                  <div className="space-y-1">
                    <p className="text-sm text-muted-foreground">
                      Maximum Participants
                    </p>
                    <p className="font-medium">
                      {selectedProgram?.max_participants}
                    </p>
                  </div>
                )}
              </div>
              {(selectedProgram?.max_participants ?? 0) > 0 && (
                <div className="mt-3">
                  <Progress
                    value={
                      ((selectedProgram?.current_participants || 0) /
                        (selectedProgram?.max_participants || 1)) *
                      100
                    }
                    className="h-2"
                  />
                  <p className="text-xs text-muted-foreground mt-1">
                    {selectedProgram?.spotsRemaining != null &&
                      `${selectedProgram?.spotsRemaining} spot${selectedProgram?.spotsRemaining !== 1 ? "s" : ""} remaining`}
                  </p>
                </div>
              )}
            </div>

            {/* Benefits */}
            {selectedProgram?.maturity_benefits && (
              <>
                <Separator />
                <div>
                  <h3 className="font-semibold mb-3 flex items-center gap-2">
                    <TrendingUp className="h-4 w-4" />
                    Maturity Benefits
                  </h3>
                  <p className="text-sm text-muted-foreground">
                    {selectedProgram.maturity_benefits}
                  </p>
                </div>
              </>
            )}
          </div>

          <DialogFooter>
            {selectedProgram?.isEnrolled && onViewEnrollment && (
              <Button
                onClick={() => {
                  setDetailsDialogOpen(false);
                  onViewEnrollment();
                }}
              >
                View my enrolment
              </Button>
            )}
            {selectedProgram?.canJoin && (
              <Button
                onClick={() => {
                  setDetailsDialogOpen(false);
                  openEnrollDialog(selectedProgram);
                }}
                disabled={!walletAvailable}
                className="bg-[#0055E7] hover:bg-[#0044B8]"
              >
                <Target className="h-4 w-4 mr-2" />
                Join This Program
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
