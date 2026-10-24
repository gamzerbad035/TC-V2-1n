"use client";
import { programmeDate } from "@/lib/programme-terms";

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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import {
  Plus,
  Edit2,
  Trash2,
  Users,
  TrendingUp,
  Calendar,
  DollarSign,
  Lock,
  Unlock,
  CheckCircle2,
  AlertCircle,
  Percent,
  Eye,
  Target,
} from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { format } from "date-fns";
import { SavingsProgramDetail } from "./savings-program-detail";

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
  program_duration_months: number | null;
  maturity_date: string | null;
  enrollment_start_date?: string | null;
  enrollment_end_date?: string | null;
  contribution_frequency: string;
  auto_deduct_enabled: boolean;
  max_participants: number | null;
  current_participants: number;
  is_active: boolean;
  enrollment_open: boolean;
  created_at: string;
}

interface SavingsProgramsManagerProps {
  organizationId: string;
}

export function SavingsProgramsManager({
  organizationId,
}: SavingsProgramsManagerProps) {
  const [programs, setPrograms] = useState<SavingsProgram[]>([]);
  const [loading, setLoading] = useState(true);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingProgram, setEditingProgram] = useState<SavingsProgram | null>(
    null,
  );
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [selectedProgramId, setSelectedProgramId] = useState<string | null>(
    null,
  );

  // Form state
  const [formData, setFormData] = useState({
    program_name: "",
    description: "",
    program_type: "flexible",
    minimum_contribution: "",
    maximum_contribution: "",
    interest_rate: "",
    interest_calculation_method: "none",
    interest_period: "monthly",
    lock_in_period_days: "0",
    program_duration_months: "",
    maturity_date: "",
    enrollment_start_date: "",
    enrollment_end_date: "",
    contribution_frequency: "flexible",
    auto_deduct_enabled: false,
    max_participants: "",
    is_active: true,
    enrollment_open: true,
  });

  useEffect(() => {
    fetchPrograms();
  }, [organizationId]);

  const [loadError, setLoadError] = useState("");
  const fetchPrograms = async () => {
    setLoadError("");
    setLoading(true);
    try {
      const response = await fetch(
        `/api/cooperative/savings-programs?org_id=${organizationId}`,
      );
      if (!response.ok) {
        const body = await response.json();
        throw new Error(body.error || "Programmes could not be loaded");
      }
      if (response.ok) {
        const data = await response.json();
        setPrograms(data);
      }
    } catch (error) {
      setLoadError(
        error instanceof Error
          ? error.message
          : "Programmes could not be loaded",
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    try {
      const payload = {
        ...formData,
        organization_id: organizationId,
        minimum_contribution: parseFloat(formData.minimum_contribution),
        maximum_contribution: formData.maximum_contribution
          ? parseFloat(formData.maximum_contribution)
          : null,
        interest_rate: parseFloat(formData.interest_rate || "0"),
        lock_in_period_days: parseInt(formData.lock_in_period_days || "0"),
        program_duration_months: formData.program_duration_months
          ? parseInt(formData.program_duration_months)
          : null,
        max_participants: formData.max_participants
          ? parseInt(formData.max_participants)
          : null,
      };

      const url = editingProgram
        ? `/api/cooperative/savings-programs/${editingProgram.id}`
        : "/api/cooperative/savings-programs";

      const response = await fetch(url, {
        method: editingProgram ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (response.ok) {
        setSuccess(
          editingProgram
            ? "Program updated successfully!"
            : "Program created successfully!",
        );
        setIsDialogOpen(false);
        resetForm();
        fetchPrograms();
      } else {
        const data = await response.json();
        setError(data.error || "Failed to save program");
      }
    } catch (error) {
      setError("An error occurred while saving the program");
    }
  };

  const resetForm = () => {
    setFormData({
      program_name: "",
      description: "",
      program_type: "flexible",
      minimum_contribution: "",
      maximum_contribution: "",
      interest_rate: "",
      interest_calculation_method: "none",
      interest_period: "monthly",
      lock_in_period_days: "0",
      program_duration_months: "",
      maturity_date: "",
      enrollment_start_date: "",
      enrollment_end_date: "",
      contribution_frequency: "flexible",
      auto_deduct_enabled: false,
      max_participants: "",
      is_active: true,
      enrollment_open: true,
    });
    setEditingProgram(null);
  };

  const handleEdit = (program: SavingsProgram) => {
    setEditingProgram(program);
    setFormData({
      program_name: program.program_name,
      description: program.description || "",
      program_type: program.program_type,
      minimum_contribution: program.minimum_contribution.toString(),
      maximum_contribution: program.maximum_contribution?.toString() || "",
      interest_rate: program.interest_rate.toString(),
      interest_calculation_method: program.interest_calculation_method,
      interest_period: program.interest_period,
      lock_in_period_days: program.lock_in_period_days.toString(),
      program_duration_months:
        program.program_duration_months?.toString() || "",
      maturity_date: programmeDate(program.maturity_date),
      enrollment_start_date: programmeDate(program.enrollment_start_date),
      enrollment_end_date: programmeDate(program.enrollment_end_date),
      contribution_frequency: program.contribution_frequency,
      auto_deduct_enabled: program.auto_deduct_enabled,
      max_participants: program.max_participants?.toString() || "",
      is_active: program.is_active,
      enrollment_open: program.enrollment_open,
    });
    setIsDialogOpen(true);
  };

  const handleDelete = async (programId: string) => {
    if (
      !confirm(
        "Are you sure you want to delete this program? This action cannot be undone.",
      )
    ) {
      return;
    }

    console.log("[v0] Deleting program:", programId);

    try {
      const response = await fetch(
        `/api/cooperative/savings-programs/${programId}`,
        {
          method: "DELETE",
          credentials: "include",
        },
      );

      const data = await response.json();
      console.log("[v0] Delete response:", response.status, data);

      if (response.ok) {
        setSuccess("Program deleted successfully!");
        setError("");
        setTimeout(() => setSuccess(""), 3000);
        fetchPrograms();
      } else {
        const errorMsg =
          data.error || data.details || "Failed to delete program";
        console.error("[v0] Delete failed:", errorMsg);
        setError(errorMsg);
      }
    } catch (error) {
      console.error("[v0] Delete error:", error);
      setError("An error occurred while deleting the program");
    }
  };

  const toggleProgramStatus = async (
    program: SavingsProgram,
    field: "is_active" | "enrollment_open",
  ) => {
    try {
      console.log("[v0] Toggling", field, "for program:", program.id);
      const newValue = !program[field];
      console.log("[v0] New value:", newValue);

      const response = await fetch(
        `/api/cooperative/savings-programs/${program.id}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            [field]: newValue,
          }),
        },
      );

      console.log("[v0] Toggle response:", response.status);

      if (response.ok) {
        setSuccess(
          `Program ${field === "is_active" ? "status" : "enrollment"} updated successfully!`,
        );
        setTimeout(() => setSuccess(""), 3000);
        fetchPrograms();
      } else {
        const data = await response.json();
        console.error("[v0] Toggle failed:", data);
        setError(data.error || "Failed to update program");
      }
    } catch (error) {
      console.error("[v0] Error toggling status:", error);
      setError("An error occurred while updating the program");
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

  if (loading) {
    return (
      <div className="flex items-center justify-center p-8">
        <div className="text-muted-foreground">Loading savings programs...</div>
      </div>
    );
  }

  // Show detail view if a program is selected
  if (selectedProgramId) {
    return (
      <SavingsProgramDetail
        programId={selectedProgramId}
        onBack={() => {
          setSelectedProgramId(null);
          fetchPrograms();
        }}
      />
    );
  }

  return (
    <div className="space-y-6">
      {loadError && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
        >
          {loadError}
          <Button variant="ghost" onClick={fetchPrograms}>
            Retry
          </Button>
        </div>
      )}
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-foreground">
            Savings Programs
          </h2>
          <p className="text-muted-foreground">
            Create and manage savings programs for members
          </p>
        </div>
        <Dialog
          open={isDialogOpen}
          onOpenChange={(open) => {
            setIsDialogOpen(open);
            if (!open) resetForm();
          }}
        >
          <DialogTrigger asChild>
            <Button>
              <Plus className="mr-2 h-4 w-4" />
              Create Program
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto sm:max-h-[85vh]">
            <DialogHeader className="text-left">
              <DialogTitle>
                {editingProgram ? "Edit" : "Create"} Savings Program
              </DialogTitle>
              <DialogDescription>
                Set up a new savings program for your cooperative members
              </DialogDescription>
            </DialogHeader>

            <form onSubmit={handleSubmit} className="space-y-6 px-1">
              {/* Basic Information */}
              <div className="space-y-4">
                <h3 className="font-semibold text-foreground">
                  Basic Information
                </h3>
                <div className="grid gap-4">
                  <div>
                    <Label htmlFor="program_name">Program Name *</Label>
                    <Input
                      id="program_name"
                      value={formData.program_name}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          program_name: e.target.value,
                        })
                      }
                      placeholder="e.g., Emergency Savings Fund"
                      required
                    />
                  </div>
                  <div>
                    <Label htmlFor="description">Description</Label>
                    <Textarea
                      id="description"
                      value={formData.description}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          description: e.target.value,
                        })
                      }
                      placeholder="Describe the program benefits and requirements"
                      rows={3}
                    />
                  </div>
                  <div>
                    <Label htmlFor="program_type">Program Type *</Label>
                    <Select
                      value={formData.program_type}
                      onValueChange={(value) =>
                        setFormData({ ...formData, program_type: value })
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="flexible">
                          Flexible - Save at your own pace
                        </SelectItem>
                        <SelectItem value="fixed">
                          Fixed - Regular fixed contributions
                        </SelectItem>
                        <SelectItem value="target">
                          Target - Save towards a goal
                        </SelectItem>
                        <SelectItem value="thrift">
                          Thrift - Traditional thrift savings
                        </SelectItem>
                        <SelectItem value="investment">
                          Investment - Higher interest returns
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>

              {/* Contribution Settings */}
              <div className="space-y-4">
                <h3 className="font-semibold text-foreground">
                  Contribution Settings
                </h3>
                <div className="grid gap-4 md:grid-cols-2">
                  <div>
                    <Label htmlFor="minimum_contribution">
                      Minimum Contribution (₦) *
                    </Label>
                    <Input
                      id="minimum_contribution"
                      type="number"
                      step="0.01"
                      min="0"
                      value={formData.minimum_contribution}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          minimum_contribution: e.target.value,
                        })
                      }
                      placeholder="0.00"
                      required
                    />
                  </div>
                  <div>
                    <Label htmlFor="maximum_contribution">
                      Maximum Contribution (₦)
                    </Label>
                    <Input
                      id="maximum_contribution"
                      type="number"
                      step="0.01"
                      min="0"
                      value={formData.maximum_contribution}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          maximum_contribution: e.target.value,
                        })
                      }
                      placeholder="No limit"
                    />
                  </div>
                  <div>
                    <Label htmlFor="contribution_frequency">
                      Contribution Frequency
                    </Label>
                    <Select
                      value={formData.contribution_frequency}
                      onValueChange={(value) =>
                        setFormData({
                          ...formData,
                          contribution_frequency: value,
                        })
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="flexible">Flexible</SelectItem>
                        <SelectItem value="daily">Daily</SelectItem>
                        <SelectItem value="weekly">Weekly</SelectItem>
                        <SelectItem value="monthly">Monthly</SelectItem>
                        <SelectItem value="quarterly">Quarterly</SelectItem>
                        <SelectItem value="one-time">One-Time</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>

              {/* Interest Settings */}
              <div className="space-y-4">
                <h3 className="font-semibold text-foreground">
                  Interest Settings
                </h3>
                <div className="grid gap-4 md:grid-cols-3">
                  <div>
                    <Label htmlFor="interest_rate">Interest Rate (%)</Label>
                    <Input
                      id="interest_rate"
                      type="number"
                      step="0.01"
                      min="0"
                      max="100"
                      value={formData.interest_rate}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          interest_rate: e.target.value,
                        })
                      }
                      placeholder="0.00"
                    />
                  </div>
                  <div>
                    <Label htmlFor="interest_calculation_method">
                      Calculation Method
                    </Label>
                    <Select
                      value={formData.interest_calculation_method}
                      onValueChange={(value) =>
                        setFormData({
                          ...formData,
                          interest_calculation_method: value,
                        })
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">None</SelectItem>
                        <SelectItem value="simple">Simple Interest</SelectItem>
                        <SelectItem value="compound">
                          Compound Interest
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label htmlFor="interest_period">Interest Period</Label>
                    <Select
                      value={formData.interest_period}
                      onValueChange={(value) =>
                        setFormData({ ...formData, interest_period: value })
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="daily">Daily</SelectItem>
                        <SelectItem value="monthly">Monthly</SelectItem>
                        <SelectItem value="quarterly">Quarterly</SelectItem>
                        <SelectItem value="annually">Annually</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>

              {/* Duration & Lock-in */}
              <div className="space-y-4">
                <h3 className="font-semibold text-foreground">
                  Duration & Restrictions
                </h3>
                <div className="grid gap-4 md:grid-cols-3">
                  <div>
                    <Label htmlFor="lock_in_period_days">
                      Lock-in Period (Days)
                    </Label>
                    <Input
                      id="lock_in_period_days"
                      type="number"
                      min="0"
                      value={formData.lock_in_period_days}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          lock_in_period_days: e.target.value,
                        })
                      }
                      placeholder="0"
                    />
                    <p className="text-xs text-muted-foreground mt-1">
                      Minimum days before withdrawal
                    </p>
                  </div>
                  <div>
                    <Label htmlFor="program_duration_months">
                      Program Duration (Months)
                    </Label>
                    <Input
                      id="program_duration_months"
                      type="number"
                      min="1"
                      value={formData.program_duration_months}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          program_duration_months: e.target.value,
                        })
                      }
                      placeholder="Indefinite"
                    />
                  </div>
                  <div>
                    <Label htmlFor="max_participants">Max Participants</Label>
                    <Input
                      id="max_participants"
                      type="number"
                      min="1"
                      value={formData.max_participants}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          max_participants: e.target.value,
                        })
                      }
                      placeholder="Unlimited"
                    />
                    <p className="text-xs text-muted-foreground mt-1">
                      Maximum number of members
                    </p>
                  </div>
                </div>
              </div>

              <section className="space-y-4">
                <h3 className="font-semibold">Enrolment & maturity dates</h3>
                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <Label htmlFor="programme-opens">Enrolment opens</Label>
                    <Input
                      id="programme-opens"
                      type="date"
                      value={formData.enrollment_start_date}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          enrollment_start_date: e.target.value,
                        })
                      }
                    />
                  </div>
                  <div>
                    <Label htmlFor="programme-closes">Enrolment closes</Label>
                    <Input
                      id="programme-closes"
                      type="date"
                      min={formData.enrollment_start_date || undefined}
                      value={formData.enrollment_end_date}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          enrollment_end_date: e.target.value,
                        })
                      }
                    />
                  </div>
                  <div>
                    <Label htmlFor="programme-matures">Maturity date</Label>
                    <Input
                      id="programme-matures"
                      type="date"
                      min={
                        formData.enrollment_end_date ||
                        formData.enrollment_start_date ||
                        undefined
                      }
                      value={formData.maturity_date}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          maturity_date: e.target.value,
                        })
                      }
                    />
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  Dates use Africa/Lagos time. Leave an enrolment date blank for
                  an open-ended window. Withdrawals remain subject to the
                  programme’s maturity and lock-in terms.
                </p>
              </section>
              {/* Target Settings */}
              <div className="space-y-4">
                <h3 className="font-semibold text-foreground">
                  Target & Goals
                </h3>
                <div className="grid gap-4 md:grid-cols-2">
                  <div>
                    <Label htmlFor="total_contributions_target">
                      Total Contributions Target (₦)
                    </Label>
                    <Input
                      id="total_contributions_target"
                      type="number"
                      step="0.01"
                      min="0"
                      placeholder="Optional target amount"
                    />
                    <p className="text-xs text-muted-foreground mt-1">
                      Target total from all members
                    </p>
                  </div>
                  <div className="flex items-end">
                    <Alert>
                      <Target className="h-4 w-4" />
                      <AlertDescription className="text-xs">
                        Set targets to track program goals and member progress
                      </AlertDescription>
                    </Alert>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-4 rounded-lg border p-4">
                <div>
                  <Label htmlFor="programme-auto-deduct" className="text-base">
                    Allow automatic contributions
                  </Label>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Members must authorize their own wallet schedule. Programme
                    limits, frequency and maturity dates still apply.
                  </p>
                </div>
                <Switch
                  id="programme-auto-deduct"
                  checked={formData.auto_deduct_enabled}
                  onCheckedChange={(value) =>
                    setFormData({ ...formData, auto_deduct_enabled: value })
                  }
                />
              </div>
              {/* Status Toggles */}
              <div className="space-y-4">
                <h3 className="font-semibold text-foreground">
                  Program Status
                </h3>
                <div className="flex flex-col gap-4">
                  <div className="flex items-center justify-between p-4 rounded-lg border">
                    <div>
                      <Label htmlFor="is_active" className="text-base">
                        Active Program
                      </Label>
                      <p className="text-sm text-muted-foreground">
                        Members can see and interact with this program
                      </p>
                    </div>
                    <Switch
                      id="is_active"
                      checked={formData.is_active}
                      onCheckedChange={(checked) =>
                        setFormData({ ...formData, is_active: checked })
                      }
                    />
                  </div>
                  <div className="flex items-center justify-between p-4 rounded-lg border">
                    <div>
                      <Label htmlFor="enrollment_open" className="text-base">
                        Enrollment Open
                      </Label>
                      <p className="text-sm text-muted-foreground">
                        Allow new members to join this program
                      </p>
                    </div>
                    <Switch
                      id="enrollment_open"
                      checked={formData.enrollment_open}
                      onCheckedChange={(checked) =>
                        setFormData({ ...formData, enrollment_open: checked })
                      }
                    />
                  </div>
                </div>
              </div>

              {error && (
                <Alert variant="destructive">
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}

              <div className="flex flex-col-reverse gap-2 pt-4 sm:flex-row sm:justify-end sm:gap-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setIsDialogOpen(false);
                    resetForm();
                  }}
                  className="w-full sm:w-auto"
                >
                  Cancel
                </Button>
                <Button type="submit" className="w-full sm:w-auto">
                  {editingProgram ? "Update" : "Create"} Program
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {/* Success/Error Messages */}
      {success && (
        <Alert className="border-green-200 bg-green-50">
          <CheckCircle2 className="h-4 w-4 text-green-600" />
          <AlertDescription className="text-green-800">
            {success}
          </AlertDescription>
        </Alert>
      )}

      {/* Programs Grid */}
      {programs.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <DollarSign className="h-12 w-12 text-muted-foreground mb-4" />
            <p className="text-muted-foreground text-center">
              No savings programs yet. Create your first program to get started.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {programs.map((program) => (
            <Card key={program.id} className="relative">
              <CardHeader>
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <CardTitle className="text-lg">
                      {program.program_name}
                    </CardTitle>
                    <div className="flex items-center gap-2 mt-2">
                      <Badge
                        className={getProgramTypeColor(program.program_type)}
                      >
                        {program.program_type}
                      </Badge>
                      {!program.is_active && (
                        <Badge variant="secondary">Inactive</Badge>
                      )}
                      {!program.enrollment_open && (
                        <Badge variant="outline">Closed</Badge>
                      )}
                    </div>
                  </div>
                  <div className="flex gap-1">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setSelectedProgramId(program.id)}
                      title="View Details"
                    >
                      <Eye className="h-4 w-4" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => handleEdit(program)}
                      title="Edit"
                    >
                      <Edit2 className="h-4 w-4" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => handleDelete(program.id)}
                      title="Delete"
                    >
                      <Trash2 className="h-4 w-4 text-red-600" />
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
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
                        <Percent className="h-3 w-3" />
                        Interest Rate
                      </span>
                      <span className="font-medium text-green-600">
                        {program.interest_rate}% {program.interest_period}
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

                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground flex items-center gap-1">
                      <Calendar className="h-3 w-3" />
                      Frequency
                    </span>
                    <span className="font-medium capitalize">
                      {program.contribution_frequency}
                    </span>
                  </div>
                </div>

                <div className="flex gap-2 pt-2">
                  <Button
                    size="sm"
                    variant="outline"
                    className="flex-1"
                    onClick={() => toggleProgramStatus(program, "is_active")}
                  >
                    {program.is_active ? (
                      <>
                        <Lock className="mr-1 h-3 w-3" />
                        Deactivate
                      </>
                    ) : (
                      <>
                        <Unlock className="mr-1 h-3 w-3" />
                        Activate
                      </>
                    )}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="flex-1"
                    onClick={() =>
                      toggleProgramStatus(program, "enrollment_open")
                    }
                  >
                    {program.enrollment_open ? "Close" : "Open"} Enrollment
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
