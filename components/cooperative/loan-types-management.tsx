"use client";

import { useState } from "react";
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
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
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
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "sonner";
import {
  Plus,
  MoreHorizontal,
  Percent,
  Users,
  Edit,
  Trash2,
} from "lucide-react";

interface LoanType {
  id: string;
  name: string;
  code: string;
  description: string | null;
  min_amount: number;
  max_amount: number;
  min_duration_months: number;
  max_duration_months: number;
  interest_rate: number;
  interest_type: "flat" | "fixed" | "reducing" | "compound";
  processing_fee_percent: number;
  min_savings_percent: number;
  requires_guarantor: boolean;
  num_guarantors_required: number;
  status: "active" | "inactive";
}

interface LoanTypesManagementProps {
  loanTypes: LoanType[];
  organizationId: string;
}

const defaultFormData = {
  name: "",
  code: "",
  description: "",
  min_amount: 10000,
  max_amount: 1000000,
  min_duration_months: 1,
  max_duration_months: 24,
  interest_rate: 5,
  interest_type: "flat" as LoanType["interest_type"],
  processing_fee_percent: 0,
  min_savings_percent: 0,
  requires_guarantor: true,
  num_guarantors_required: 2,
  status: "active" as LoanType["status"],
};

export function LoanTypesManagement({
  loanTypes: initialTypes,
  organizationId,
}: LoanTypesManagementProps) {
  const [loanTypes, setLoanTypes] = useState(initialTypes);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingType, setEditingType] = useState<LoanType | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [formData, setFormData] = useState(defaultFormData);

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency: "NGN",
      minimumFractionDigits: 0,
    }).format(amount);
  };

  const handleOpenDialog = (type?: LoanType) => {
    if (type) {
      setEditingType(type);
      setFormData({
        name: type.name,
        code: type.code,
        description: type.description || "",
        min_amount: type.min_amount,
        max_amount: type.max_amount,
        min_duration_months: type.min_duration_months,
        max_duration_months: type.max_duration_months,
        interest_rate: type.interest_rate,
        interest_type:
          type.interest_type === "fixed" ? "flat" : type.interest_type,
        processing_fee_percent: type.processing_fee_percent,
        min_savings_percent: type.min_savings_percent ?? 0,
        requires_guarantor: type.requires_guarantor,
        num_guarantors_required: type.num_guarantors_required,
        status: type.status,
      });
    } else {
      setEditingType(null);
      setFormData(defaultFormData);
    }
    setIsDialogOpen(true);
  };

  const handleSave = async () => {
    // Enhanced validation
    if (!formData.name?.trim() || !formData.code?.trim()) {
      toast.error("Please fill name and code");
      return;
    }

    if (formData.min_amount <= 0 || formData.max_amount <= 0) {
      toast.error("Amount values must be greater than 0");
      return;
    }

    if (formData.min_amount > formData.max_amount) {
      toast.error("Minimum amount cannot be greater than maximum amount");
      return;
    }

    if (
      formData.min_duration_months <= 0 ||
      formData.max_duration_months <= 0
    ) {
      toast.error("Duration values must be greater than 0");
      return;
    }

    if (formData.min_duration_months > formData.max_duration_months) {
      toast.error("Minimum duration cannot be greater than maximum duration");
      return;
    }

    setIsLoading(true);
    try {
      const payload = {
        ...formData,
        id: editingType?.id,
        organization_id: organizationId,
        name: formData.name.trim(),
        code: formData.code.trim().toUpperCase(),
      };

      const response = await fetch(
        editingType
          ? `/api/cooperative/loan-types/${editingType.id}`
          : "/api/cooperative/loan-types",
        {
          method: editingType ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to save loan type");
      }

      if (editingType) {
        setLoanTypes(
          loanTypes.map((t) => (t.id === data.loanType.id ? data.loanType : t)),
        );
      } else {
        setLoanTypes([data.loanType, ...loanTypes]);
      }

      setIsDialogOpen(false);
      toast.success(
        editingType
          ? "Loan type updated successfully"
          : "Loan type created successfully",
      );
    } catch (error: any) {
      toast.error(error.message || "An error occurred while saving");
    } finally {
      setIsLoading(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (
      !confirm(
        "Are you sure you want to archive this loan product? Existing loans will be retained.",
      )
    )
      return;

    try {
      const response = await fetch(`/api/cooperative/loan-types/${id}`, {
        method: "DELETE",
      });

      if (!response.ok) throw new Error("Failed to delete");

      setLoanTypes(loanTypes.filter((t) => t.id !== id));
      toast.success("Loan product archived");
    } catch (error) {
      toast.error("Failed to delete loan type");
    }
  };

  return (
    <div className="space-y-6">
      {/* Stats */}
      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Total Products
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{loanTypes.length}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Active
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">
              {loanTypes.filter((t) => t.status === "active").length}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Avg Interest
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-blue-600">
              {loanTypes.length > 0
                ? (
                    loanTypes.reduce((sum, t) => sum + t.interest_rate, 0) /
                    loanTypes.length
                  ).toFixed(1)
                : 0}
              %
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Max Amount
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {formatCurrency(
                Math.max(...loanTypes.map((t) => t.max_amount), 0),
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Loan Types List */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Loan Products</CardTitle>
              <CardDescription>
                Define loan types available to your members
              </CardDescription>
            </div>
            <Button onClick={() => handleOpenDialog()}>
              <Plus className="mr-2 h-4 w-4" />
              Add Loan Type
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {loanTypes.length === 0 ? (
            <div className="py-8 text-center text-muted-foreground">
              No loan types configured. Add your first loan product.
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Code</TableHead>
                  <TableHead>Amount Range</TableHead>
                  <TableHead>Duration</TableHead>
                  <TableHead>Annual interest</TableHead>
                  <TableHead>Guarantors</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="w-[50px]"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loanTypes.map((type) => (
                  <TableRow key={type.id}>
                    <TableCell>
                      <div>
                        <p className="font-medium">{type.name}</p>
                        {type.description && (
                          <p className="max-w-xs truncate text-xs text-muted-foreground">
                            {type.description}
                          </p>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">{type.code}</Badge>
                    </TableCell>
                    <TableCell className="text-sm">
                      {formatCurrency(type.min_amount)} -{" "}
                      {formatCurrency(type.max_amount)}
                    </TableCell>
                    <TableCell className="text-sm">
                      {type.min_duration_months} - {type.max_duration_months}{" "}
                      months
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1">
                        <Percent className="h-3 w-3 text-muted-foreground" />
                        <span>{type.interest_rate}%</span>
                        <span className="text-xs text-muted-foreground">
                          (
                          {type.interest_type === "fixed"
                            ? "flat"
                            : type.interest_type}
                          )
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>
                      {type.requires_guarantor ? (
                        <Badge variant="secondary">
                          <Users className="mr-1 h-3 w-3" />
                          {type.num_guarantors_required}
                        </Badge>
                      ) : (
                        <span className="text-muted-foreground">None</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          type.status === "active" ? "default" : "secondary"
                        }
                      >
                        {type.status}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon">
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem
                            onClick={() => handleOpenDialog(type)}
                          >
                            <Edit className="mr-2 h-4 w-4" />
                            Edit
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => handleDelete(type.id)}
                            className="text-red-600"
                          >
                            <Trash2 className="mr-2 h-4 w-4" />
                            Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Create/Edit Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editingType ? "Edit Loan Type" : "Create Loan Type"}
            </DialogTitle>
            <DialogDescription>
              Configure loan product terms and conditions
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Name *</Label>
                <Input
                  value={formData.name}
                  onChange={(e) =>
                    setFormData({ ...formData, name: e.target.value })
                  }
                  placeholder="Personal Loan"
                />
              </div>
              <div className="space-y-2">
                <Label>Code *</Label>
                <Input
                  value={formData.code}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      code: e.target.value.toUpperCase(),
                    })
                  }
                  placeholder="PL001"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Description</Label>
              <Textarea
                value={formData.description}
                onChange={(e) =>
                  setFormData({ ...formData, description: e.target.value })
                }
                placeholder="Loan for personal needs..."
                rows={2}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Minimum Amount (₦)</Label>
                <Input
                  type="number"
                  value={formData.min_amount}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      min_amount: Number(e.target.value),
                    })
                  }
                />
              </div>
              <div className="space-y-2">
                <Label>Maximum Amount (₦)</Label>
                <Input
                  type="number"
                  value={formData.max_amount}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      max_amount: Number(e.target.value),
                    })
                  }
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Min Duration (months)</Label>
                <Input
                  type="number"
                  value={formData.min_duration_months}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      min_duration_months: Number(e.target.value),
                    })
                  }
                />
              </div>
              <div className="space-y-2">
                <Label>Max Duration (months)</Label>
                <Input
                  type="number"
                  value={formData.max_duration_months}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      max_duration_months: Number(e.target.value),
                    })
                  }
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Annual interest rate (%)</Label>
                <Input
                  type="number"
                  step="0.01"
                  min={0}
                  max={100}
                  value={formData.interest_rate}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      interest_rate: Number(e.target.value),
                    })
                  }
                />
              </div>
              <div className="space-y-2">
                <Label>Interest method</Label>
                <Select
                  value={formData.interest_type}
                  onValueChange={(value: any) =>
                    setFormData({ ...formData, interest_type: value })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="flat">Annual flat interest</SelectItem>
                    {["reducing", "compound"].includes(
                      formData.interest_type,
                    ) && (
                      <SelectItem value={formData.interest_type} disabled>
                        Legacy method — select annual flat interest
                      </SelectItem>
                    )}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <p className="text-sm text-muted-foreground">
              Interest is an annual flat rate, prorated for the loan duration.
              Use 0% for an interest-free product. Rate changes apply only to
              future applications. Products with processing fees require an
              assisted application.
            </p>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Processing Fee (%)</Label>
                <Input
                  type="number"
                  step="0.1"
                  value={formData.processing_fee_percent}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      processing_fee_percent: Number(e.target.value),
                    })
                  }
                />
              </div>
              <div className="space-y-2">
                <Label>Minimum savings (% of principal)</Label>
                <Input
                  type="number"
                  step="0.1"
                  value={formData.min_savings_percent}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      min_savings_percent: Number(e.target.value),
                    })
                  }
                />
              </div>
            </div>

            <div className="flex items-center justify-between rounded-lg border p-4">
              <div>
                <Label>Requires Guarantor</Label>
                <p className="text-xs text-muted-foreground">
                  Members must provide guarantors
                </p>
              </div>
              <Switch
                checked={formData.requires_guarantor}
                onCheckedChange={(checked) =>
                  setFormData({ ...formData, requires_guarantor: checked })
                }
              />
            </div>

            {formData.requires_guarantor && (
              <div className="space-y-2">
                <Label>Number of Guarantors Required</Label>
                <Select
                  value={String(formData.num_guarantors_required)}
                  onValueChange={(value) =>
                    setFormData({
                      ...formData,
                      num_guarantors_required: Number(value),
                    })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">1 Guarantor</SelectItem>
                    <SelectItem value="2">2 Guarantors</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="space-y-2">
              <Label>Status</Label>
              <Select
                value={formData.status}
                onValueChange={(value: any) =>
                  setFormData({ ...formData, status: value })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="inactive">Inactive</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleSave} disabled={isLoading}>
              {isLoading ? "Saving..." : editingType ? "Update" : "Create"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
