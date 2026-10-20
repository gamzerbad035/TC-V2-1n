"use client";
import { useMemberRequestKey } from "@/lib/member-request-key";

import { useState, useEffect } from "react";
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
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  PiggyBank,
  Plus,
  TrendingUp,
  Wallet,
  AlertCircle,
  CheckCircle2,
  Target,
  Calendar,
  DollarSign,
  Percent,
  ArrowRight,
  Lock,
  Users,
} from "lucide-react";
import { format } from "date-fns";
import { AvailableSavingsPrograms } from "./available-savings-programs";
import { MemberSavings } from "./member-savings";

interface SavingsProgram {
  id: string;
  program_name: string;
  description: string;
  program_type: string;
  minimum_contribution: number;
  maximum_contribution: number | null;
  interest_rate: number;
  interest_calculation_method: string;
  interest_period: string;
  lock_in_period_days: number;
  contribution_frequency: string;
  current_participants: number;
  max_participants: number | null;
  is_active: boolean;
  enrollment_open: boolean;
}

interface Enrollment {
  id: string;
  program_id: string;
  enrolled_amount: number;
  target_amount: number | null;
  enrollment_status: string;
  enrollment_date: string;
  savings_programs: SavingsProgram;
}

interface MemberBankDetails {
  bank_account_number?: string;
  bank_account_name?: string;
  bank_code?: string;
  bank_name?: string;
}

interface MemberSavingsDashboardProps {
  memberId: string;
  organizationId: string;
  walletBalance: number;
  memberBankDetails?: MemberBankDetails;
}

export function MemberSavingsDashboard({
  memberId,
  organizationId,
  walletBalance,
  memberBankDetails,
}: MemberSavingsDashboardProps) {
  const requestKey = useMemberRequestKey();
  const [availablePrograms, setAvailablePrograms] = useState<SavingsProgram[]>(
    [],
  );
  const [myEnrollments, setMyEnrollments] = useState<Enrollment[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedProgram, setSelectedProgram] = useState<SavingsProgram | null>(
    null,
  );
  const [isEnrollDialogOpen, setIsEnrollDialogOpen] = useState(false);
  const [isContributeDialogOpen, setIsContributeDialogOpen] = useState(false);
  const [selectedEnrollment, setSelectedEnrollment] =
    useState<Enrollment | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Enrollment form
  const [enrollmentAmount, setEnrollmentAmount] = useState("");
  const [targetAmount, setTargetAmount] = useState("");

  // Contribution form
  const [contributionAmount, setContributionAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("wallet");

  useEffect(() => {
    fetchData();
  }, [memberId, organizationId]);

  const fetchData = async () => {
    try {
      // Fetch available programs
      const programsRes = await fetch(
        `/api/member/savings-programs?org_id=${organizationId}`,
        {
          credentials: "include",
          cache: "no-store", // Ensure fresh data
        },
      );
      if (!programsRes.ok)
        throw Error("Available programmes could not be loaded. Please retry.");
      if (programsRes.ok) {
        const programs = await programsRes.json();
        setAvailablePrograms(
          Array.isArray(programs) ? programs : programs.programs || [],
        );
      }

      // Fetch my enrollments
      const enrollmentsRes = await fetch(
        `/api/member/savings-enrollments?member_id=${memberId}`,
        {
          credentials: "include",
          cache: "no-store", // Ensure fresh data
        },
      );
      if (!enrollmentsRes.ok)
        throw Error(
          "Your programme enrolments could not be loaded. Please retry.",
        );
      if (enrollmentsRes.ok) {
        const enrollments = await enrollmentsRes.json();
        setMyEnrollments(enrollments);
      }
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Savings data unavailable. Please retry.",
      );
    } finally {
      setLoading(false);
    }
  };

  const handleEnroll = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (!selectedProgram) return;

    const amount = parseFloat(enrollmentAmount);
    if (amount < selectedProgram.minimum_contribution) {
      setError(
        `Minimum contribution is ₦${selectedProgram.minimum_contribution.toLocaleString()}`,
      );
      return;
    }

    if (
      selectedProgram.maximum_contribution &&
      amount > selectedProgram.maximum_contribution
    ) {
      setError(
        `Maximum contribution is ₦${selectedProgram.maximum_contribution.toLocaleString()}`,
      );
      return;
    }

    if (amount > walletBalance) {
      setError("Insufficient wallet balance");
      return;
    }

    try {
      const response = await fetch("/api/member/savings-enrollments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          program_id: selectedProgram.id,
          member_id: memberId,
          organization_id: organizationId,
          enrolled_amount: amount,
          target_amount: targetAmount ? parseFloat(targetAmount) : null,
        }),
      });

      if (response.ok) {
        requestKey.clear();
        setSuccess("Successfully enrolled in program!");
        setIsEnrollDialogOpen(false);
        setEnrollmentAmount("");
        setTargetAmount("");
        setSelectedProgram(null);
        // Refresh both programs and enrollments to show updated data
        await fetchData();
        // Clear success message after 3 seconds
        setTimeout(() => setSuccess(""), 3000);
      } else {
        const data = await response.json();
        setError(data.error || "Failed to enroll in program");
      }
    } catch (error) {
      setError("An error occurred while enrolling");
    }
  };

  const handleContribute = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (!selectedEnrollment) return;

    const amount = parseFloat(contributionAmount);
    const program = selectedEnrollment.savings_programs;

    if (amount < program.minimum_contribution) {
      setError(
        `Minimum contribution is ₦${program.minimum_contribution.toLocaleString()}`,
      );
      return;
    }

    if (amount > walletBalance) {
      setError("Insufficient wallet balance");
      return;
    }

    try {
      const response = await fetch("/api/member/savings-contributions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": requestKey.get({
            enrollment: selectedEnrollment.id,
            amount,
          }),
        },
        body: JSON.stringify({
          enrollment_id: selectedEnrollment.id,
          member_id: memberId,
          program_id: selectedEnrollment.program_id,
          organization_id: organizationId,
          amount,
          payment_method: paymentMethod,
        }),
      });

      if (response.ok) {
        requestKey.clear();
        setSuccess("Contribution added successfully!");
        setIsContributeDialogOpen(false);
        setContributionAmount("");
        fetchData();
      } else {
        const data = await response.json();
        setError(data.error || "Failed to add contribution");
      }
    } catch (error) {
      setError("An error occurred while adding contribution");
    }
  };

  const getProgramTypeColor = (type: string) => {
    const colors: Record<string, string> = {
      fixed: "bg-blue-100 text-blue-800",
      flexible: "bg-green-100 text-green-800",
      target: "bg-purple-100 text-purple-800",
      thrift: "bg-orange-100 text-orange-800",
      investment: "bg-indigo-100 text-indigo-800",
    };
    return colors[type] || "bg-gray-100 text-gray-800";
  };

  const calculateProgress = (enrollment: Enrollment) => {
    if (!enrollment.target_amount) return 0;
    return Math.min(
      (enrollment.enrolled_amount / enrollment.target_amount) * 100,
      100,
    );
  };

  const totalSavings = myEnrollments.reduce(
    (sum, e) => sum + e.enrolled_amount,
    0,
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center p-8">
        <div className="text-muted-foreground">Loading savings data...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Success/Error Messages */}
      {success && (
        <Alert className="border-green-200 bg-green-50">
          <CheckCircle2 className="h-4 w-4 text-green-600" />
          <AlertDescription className="text-green-800">
            {success}
          </AlertDescription>
        </Alert>
      )}
      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {/* Savings Overview */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Savings</CardTitle>
            <PiggyBank className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              ₦{totalSavings.toLocaleString()}
            </div>
            <p className="text-xs text-muted-foreground">
              Across {myEnrollments.length} programs
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              Wallet Balance
            </CardTitle>
            <Wallet className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              ₦{walletBalance.toLocaleString()}
            </div>
            <p className="text-xs text-muted-foreground">Available to save</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              Active Programs
            </CardTitle>
            <Target className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{myEnrollments.length}</div>
            <p className="text-xs text-muted-foreground">
              {availablePrograms.length} available to join
            </p>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="available" className="space-y-4">
        <TabsList className="grid w-full max-w-md grid-cols-3">
          <TabsTrigger value="available">Browse Programs</TabsTrigger>
          <TabsTrigger value="personal">Personal Savings</TabsTrigger>
          <TabsTrigger value="my-savings">My Enrollments</TabsTrigger>
        </TabsList>

        {/* Browse Available Programs Tab */}
        <TabsContent value="available" className="space-y-4">
          <AvailableSavingsPrograms
            memberId={memberId}
            organizationId={organizationId}
            walletBalance={walletBalance}
            onEnrollmentSuccess={() => {
              fetchData();
              setSuccess("Successfully enrolled in program!");
              setTimeout(() => setSuccess(""), 3000);
            }}
          />
        </TabsContent>

        {/* Personal Savings Plans Tab */}
        <TabsContent value="personal" className="space-y-4">
          <MemberSavings
            walletBalance={walletBalance}
            onWalletUpdate={fetchData}
            memberBankDetails={memberBankDetails}
          />
        </TabsContent>

        {/* My Enrollments Tab */}
        <TabsContent value="my-savings" className="space-y-4">
          {myEnrollments.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-12">
                <PiggyBank className="h-12 w-12 text-muted-foreground mb-4" />
                <p className="text-muted-foreground text-center mb-4">
                  You haven't joined any savings programs yet.
                </p>
                <Button
                  onClick={() => {
                    const tabs = document.querySelector(
                      '[value="available-programs"]',
                    ) as HTMLElement;
                    tabs?.click();
                  }}
                >
                  Browse Programs
                </Button>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {myEnrollments.map((enrollment) => {
                const program = enrollment.savings_programs;
                const progress = calculateProgress(enrollment);

                return (
                  <Card key={enrollment.id}>
                    <CardHeader>
                      <div className="flex items-start justify-between">
                        <div>
                          <CardTitle className="text-lg">
                            {program.program_name}
                          </CardTitle>
                          <Badge
                            className={getProgramTypeColor(
                              program.program_type,
                            )}
                          >
                            {program.program_type}
                          </Badge>
                        </div>
                        <Button
                          size="sm"
                          onClick={() => {
                            setSelectedEnrollment(enrollment);
                            setIsContributeDialogOpen(true);
                          }}
                        >
                          <Plus className="mr-1 h-3 w-3" />
                          Add
                        </Button>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-sm">
                          <span className="text-muted-foreground">
                            Current Balance
                          </span>
                          <span className="font-bold text-lg">
                            ₦{enrollment.enrolled_amount.toLocaleString()}
                          </span>
                        </div>

                        {enrollment.target_amount && (
                          <>
                            <div className="flex items-center justify-between text-sm">
                              <span className="text-muted-foreground">
                                Target
                              </span>
                              <span className="font-medium">
                                ₦{enrollment.target_amount.toLocaleString()}
                              </span>
                            </div>
                            <div className="space-y-1">
                              <Progress value={progress} className="h-2" />
                              <p className="text-xs text-muted-foreground text-right">
                                {progress.toFixed(1)}% achieved
                              </p>
                            </div>
                          </>
                        )}
                      </div>

                      <div className="space-y-2 pt-2 border-t">
                        {program.interest_rate > 0 && (
                          <div className="flex items-center justify-between text-sm">
                            <span className="text-muted-foreground flex items-center gap-1">
                              <Percent className="h-3 w-3" />
                              Interest Rate
                            </span>
                            <span className="font-medium text-green-600">
                              {program.interest_rate}% {program.interest_period}
                            </span>
                          </div>
                        )}

                        {program.lock_in_period_days > 0 && (
                          <div className="flex items-center justify-between text-sm">
                            <span className="text-muted-foreground flex items-center gap-1">
                              <Lock className="h-3 w-3" />
                              Lock-in Period
                            </span>
                            <span className="font-medium">
                              {program.lock_in_period_days} days
                            </span>
                          </div>
                        )}

                        <div className="flex items-center justify-between text-sm">
                          <span className="text-muted-foreground flex items-center gap-1">
                            <Calendar className="h-3 w-3" />
                            Enrolled Since
                          </span>
                          <span className="font-medium">
                            {format(
                              new Date(enrollment.enrollment_date),
                              "MMM d, yyyy",
                            )}
                          </span>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* Available Programs Tab */}
        <TabsContent value="available-programs" className="space-y-4">
          {availablePrograms.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-12">
                <PiggyBank className="h-12 w-12 text-muted-foreground mb-4" />
                <p className="text-muted-foreground text-center">
                  No savings programs available at the moment.
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {availablePrograms
                .filter((program) => {
                  // Don't show programs already enrolled in
                  return !myEnrollments.some(
                    (e) => e.program_id === program.id,
                  );
                })
                .map((program) => {
                  const canJoin =
                    program.enrollment_open &&
                    (!program.max_participants ||
                      program.current_participants < program.max_participants);

                  return (
                    <Card key={program.id} className="relative">
                      <CardHeader>
                        <CardTitle className="text-lg">
                          {program.program_name}
                        </CardTitle>
                        <Badge
                          className={getProgramTypeColor(program.program_type)}
                        >
                          {program.program_type}
                        </Badge>
                      </CardHeader>
                      <CardContent className="space-y-4">
                        {program.description && (
                          <p className="text-sm text-muted-foreground line-clamp-2">
                            {program.description}
                          </p>
                        )}

                        <div className="space-y-2">
                          <div className="flex items-center justify-between text-sm">
                            <span className="text-muted-foreground flex items-center gap-1">
                              <DollarSign className="h-3 w-3" />
                              Min. Contribution
                            </span>
                            <span className="font-medium">
                              ₦{program.minimum_contribution.toLocaleString()}
                            </span>
                          </div>

                          {program.interest_rate > 0 && (
                            <div className="flex items-center justify-between text-sm">
                              <span className="text-muted-foreground flex items-center gap-1">
                                <TrendingUp className="h-3 w-3" />
                                Interest Rate
                              </span>
                              <span className="font-medium text-green-600">
                                {program.interest_rate}%{" "}
                                {program.interest_period}
                              </span>
                            </div>
                          )}

                          <div className="flex items-center justify-between text-sm">
                            <span className="text-muted-foreground flex items-center gap-1">
                              <Users className="h-3 w-3" />
                              Participants
                            </span>
                            <span className="font-medium">
                              {program.current_participants}
                              {program.max_participants &&
                                ` / ${program.max_participants}`}
                            </span>
                          </div>

                          {program.lock_in_period_days > 0 && (
                            <div className="flex items-center justify-between text-sm">
                              <span className="text-muted-foreground flex items-center gap-1">
                                <Lock className="h-3 w-3" />
                                Lock-in Period
                              </span>
                              <span className="font-medium">
                                {program.lock_in_period_days} days
                              </span>
                            </div>
                          )}
                        </div>

                        <Button
                          className="w-full"
                          disabled={!canJoin}
                          onClick={() => {
                            setSelectedProgram(program);
                            setIsEnrollDialogOpen(true);
                          }}
                        >
                          {canJoin ? (
                            <>
                              Join Program
                              <ArrowRight className="ml-2 h-4 w-4" />
                            </>
                          ) : (
                            "Enrollment Closed"
                          )}
                        </Button>
                      </CardContent>
                    </Card>
                  );
                })}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Enrollment Dialog */}
      <Dialog open={isEnrollDialogOpen} onOpenChange={setIsEnrollDialogOpen}>
        <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto sm:max-h-[85vh]">
          <DialogHeader className="text-left">
            <DialogTitle>Join {selectedProgram?.program_name}</DialogTitle>
            <DialogDescription>
              Make your initial contribution to join this savings program
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleEnroll} className="space-y-4 px-1">
            <div className="space-y-2">
              <Label htmlFor="enrollment_amount">
                Initial Contribution (₦) *
              </Label>
              <Input
                id="enrollment_amount"
                type="number"
                inputMode="decimal"
                step="0.01"
                min={selectedProgram?.minimum_contribution}
                max={selectedProgram?.maximum_contribution || undefined}
                value={enrollmentAmount}
                onChange={(e) => setEnrollmentAmount(e.target.value)}
                placeholder="0.00"
                required
                className="text-lg"
              />
              <p className="text-xs text-muted-foreground">
                Min: ₦{selectedProgram?.minimum_contribution.toLocaleString()}
                {selectedProgram?.maximum_contribution &&
                  ` | Max: ₦${selectedProgram?.maximum_contribution.toLocaleString()}`}
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="target_amount">Personal Target (Optional)</Label>
              <Input
                id="target_amount"
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                value={targetAmount}
                onChange={(e) => setTargetAmount(e.target.value)}
                placeholder="Set a savings goal"
              />
            </div>

            <Alert className="bg-blue-50 border-blue-200">
              <Wallet className="h-4 w-4 text-blue-600" />
              <AlertDescription className="text-blue-800">
                Funds will be deducted from your wallet balance: ₦
                {walletBalance.toLocaleString()}
              </AlertDescription>
            </Alert>

            {error && (
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}

            <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end sm:gap-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsEnrollDialogOpen(false)}
                className="w-full sm:w-auto"
              >
                Cancel
              </Button>
              <Button type="submit" className="w-full sm:w-auto">
                Join & Contribute
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Contribution Dialog */}
      <Dialog
        open={isContributeDialogOpen}
        onOpenChange={setIsContributeDialogOpen}
      >
        <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto sm:max-h-[85vh]">
          <DialogHeader className="text-left">
            <DialogTitle>
              Add to {selectedEnrollment?.savings_programs.program_name}
            </DialogTitle>
            <DialogDescription>
              Make an additional contribution to your savings
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleContribute} className="space-y-4 px-1">
            <div className="rounded-lg bg-muted p-4 space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Current Balance:</span>
                <span className="font-medium">
                  ₦{selectedEnrollment?.enrolled_amount.toLocaleString()}
                </span>
              </div>
              {selectedEnrollment?.target_amount && (
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Target:</span>
                  <span className="font-medium">
                    ₦{selectedEnrollment?.target_amount.toLocaleString()}
                  </span>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="contribution_amount">
                Contribution Amount (₦) *
              </Label>
              <Input
                id="contribution_amount"
                type="number"
                inputMode="decimal"
                step="0.01"
                min={selectedEnrollment?.savings_programs.minimum_contribution}
                value={contributionAmount}
                onChange={(e) => setContributionAmount(e.target.value)}
                placeholder="0.00"
                required
                className="text-lg"
              />
              <p className="text-xs text-muted-foreground">
                Min: ₦
                {selectedEnrollment?.savings_programs.minimum_contribution.toLocaleString()}
              </p>
            </div>

            <Alert className="bg-blue-50 border-blue-200">
              <Wallet className="h-4 w-4 text-blue-600" />
              <AlertDescription className="text-blue-800">
                Wallet balance: ₦{walletBalance.toLocaleString()}
              </AlertDescription>
            </Alert>

            {error && (
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}

            <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end sm:gap-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsContributeDialogOpen(false)}
                className="w-full sm:w-auto"
              >
                Cancel
              </Button>
              <Button type="submit" className="w-full sm:w-auto">
                Add Contribution
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
