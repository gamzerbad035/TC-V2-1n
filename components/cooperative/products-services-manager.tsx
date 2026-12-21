"use client";
import { SectionLoading } from "@/components/shared/page-loading";

import type React from "react";

import { useState, useEffect, useRef } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Plus,
  Pencil,
  Trash2,
  CreditCard,
  Wallet,
  X,
  Upload,
  ImageIcon,
} from "lucide-react";
import { toast } from "sonner";
import { LoanQuotePreview } from "@/components/shared/loan-quote-preview";
// Keep the original 5 MB input limit while sending smaller requests to the server.
async function uploadPhoto(file: File) {
  if (file.size < 3500000) return file;
  const source = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 1600 / Math.max(source.width, source.height));
    canvas.width = Math.max(1, Math.round(source.width * scale));
    canvas.height = Math.max(1, Math.round(source.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw Error("Unable to prepare image.");
    context.drawImage(source, 0, 0, canvas.width, canvas.height);
    return new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(Error("Try a smaller image."))),
        "image/webp",
        0.86,
      ),
    );
  } finally {
    source.close();
  }
}

interface LoanType {
  id: string;
  name: string;
  code?: string;
  description?: string;
  interest_rate: number;
  interest_type?: string;
  min_amount: number;
  max_amount: number;
  min_duration_months: number;
  max_duration_months: number;
  processing_fee_percent?: number;
  requires_guarantor?: boolean;
  num_guarantors_required?: number;
  min_savings_percent?: number;
  membership_months?: number;
  savings_floor?: number;
  savings_multiple?: number;
  open_limit?: number;
  grace_days?: number;
  independent_review?: boolean;
  status: string;
  images?: string[];
}

interface Service {
  id: string;
  service_name: string;
  description?: string;
  category?: string;
  price?: number;
  interest_rate?: number;
  repayment_period_months?: number;
  eligibility_rules?: string;
  application_questions?: string[];
  image_url?: string;
  application_instructions?: string;
  status: string;
  images?: string[];
}

interface Props {
  organizationId: string;
}

const MAX_IMAGES = 4;

export function ProductsServicesManager({ organizationId }: Props) {
  const [loans, setLoans] = useState<LoanType[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [itemToDelete, setItemToDelete] = useState<{
    type: "loan" | "service";
    id: string;
  } | null>(null);

  const [loanImages, setLoanImages] = useState<string[]>([]);
  const [loanUploading, setLoanUploading] = useState(false);
  const loanFileInputRef = useRef<HTMLInputElement>(null);
  // Loan form state
  const [loanDialogOpen, setLoanDialogOpen] = useState(false);
  const [editingLoan, setEditingLoan] = useState<LoanType | null>(null);
  const [loanLoading, setLoanLoading] = useState(false);
  const [loanForm, setLoanForm] = useState({
    name: "",
    code: "",
    description: "",
    interest_rate: 10,
    interest_type: "flat",
    min_amount: 10000,
    max_amount: 1000000,
    min_duration_months: 1,
    max_duration_months: 12,
    processing_fee_percent: 1,
    requires_guarantor: false,
    num_guarantors_required: 0,
    min_savings_percent: 0,
    membership_months: 0,
    savings_floor: 0,
    savings_multiple: 0,
    open_limit: 1,
    grace_days: 0,
    independent_review: false,
    status: "active",
  });

  // Service form state
  const [serviceDialogOpen, setServiceDialogOpen] = useState(false);
  const [editingService, setEditingService] = useState<Service | null>(null);
  const [serviceLoading, setServiceLoading] = useState(false);
  const [serviceImages, setServiceImages] = useState<string[]>([]);
  const [serviceImageUploading, setServiceImageUploading] = useState(false);
  const serviceFileInputRef = useRef<HTMLInputElement>(null);
  const [serviceForm, setServiceForm] = useState({
    service_name: "",
    description: "",
    category: "financial",
    price: 0,
    interest_rate: 0,
    repayment_period_months: 0,
    eligibility_rules: "",
    application_instructions: "",
    application_questions: "",
    status: "active",
  });

  const handleImageUpload = async (
    files: FileList | null,
    currentImages: string[],
    setImages: (images: string[]) => void,
    setUploading: (loading: boolean) => void,
  ) => {
    if (!files || files.length === 0) return;

    const remainingSlots = MAX_IMAGES - currentImages.length;
    if (remainingSlots <= 0) {
      toast.error(`Maximum ${MAX_IMAGES} images allowed`);
      return;
    }

    if (files.length > remainingSlots) {
      toast.error("Select up to " + remainingSlots + " more photos.");
      return;
    }
    const filesToUpload = Array.from(files);
    setUploading(true);

    try {
      const uploadPromises = filesToUpload.map(async (file) => {
        // Validate file type
        if (!["image/jpeg", "image/webp", "image/png"].includes(file.type)) {
          throw new Error(`${file.name} must be a JPEG, WebP or PNG file`);
        }
        // Validate file size (max 5MB)
        if (file.size > 5 * 1024 * 1024) {
          throw new Error(`${file.name} exceeds 5MB limit`);
        }

        const formData = new FormData();
        formData.append("file", await uploadPhoto(file), "product");

        const response = await fetch("/api/upload", {
          method: "POST",
          body: formData,
        });

        if (!response.ok) {
          const error = await response.json().catch(() => ({}));
          throw new Error(
            error.error ||
              "Unable to upload. Try a smaller photo or sign in again.",
          );
        }

        const { url } = await response.json();
        return url;
      });

      const results = await Promise.allSettled(uploadPromises);
      const uploadedUrls = results.flatMap((r) =>
        r.status === "fulfilled" ? [r.value] : [],
      );
      const failure = results.find((r) => r.status === "rejected");
      if (failure)
        toast.error(
          failure.reason instanceof Error
            ? failure.reason.message
            : "Could not upload one or more photos.",
        );
      if (!uploadedUrls.length) return;
      setImages([...currentImages, ...uploadedUrls]);
      toast.success(`${uploadedUrls.length} image(s) uploaded successfully`);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to upload images",
      );
    } finally {
      setUploading(false);
    }
  };

  const resetLoanForm = () => {
    setLoanImages([]);
    setLoanForm({
      name: "",
      code: "",
      description: "",
      interest_rate: 10,
      interest_type: "flat",
      min_amount: 10000,
      max_amount: 1000000,
      min_duration_months: 1,
      max_duration_months: 12,
      processing_fee_percent: 1,
      requires_guarantor: false,
      num_guarantors_required: 0,
      min_savings_percent: 0,
      membership_months: 0,
      savings_floor: 0,
      savings_multiple: 0,
      open_limit: 1,
      grace_days: 0,
      independent_review: false,
      status: "active",
    });
    setEditingLoan(null);
  };

  const resetServiceForm = () => {
    setServiceForm({
      service_name: "",
      description: "",
      category: "financial",
      price: 0,
      interest_rate: 0,
      repayment_period_months: 0,
      eligibility_rules: "",
      application_instructions: "",
      application_questions: "",
      status: "active",
    });
    setEditingService(null);
    setServiceImages([]);
  };

  const openEditLoan = (loan: LoanType) => {
    setEditingLoan(loan);
    setLoanForm({
      name: loan.name,
      code: loan.code || "",
      description: loan.description || "",
      interest_rate: loan.interest_rate,
      interest_type: loan.interest_type || "flat",
      min_amount: loan.min_amount,
      max_amount: loan.max_amount,
      min_duration_months: loan.min_duration_months,
      max_duration_months: loan.max_duration_months,
      processing_fee_percent: loan.processing_fee_percent || 0,
      requires_guarantor: loan.requires_guarantor || false,
      num_guarantors_required: loan.num_guarantors_required || 0,
      min_savings_percent: loan.min_savings_percent || 0,
      membership_months: loan.membership_months || 0,
      savings_floor: loan.savings_floor || 0,
      savings_multiple: loan.savings_multiple || 0,
      open_limit: loan.open_limit || 1,
      grace_days: loan.grace_days || 0,
      independent_review: !!loan.independent_review,
      status: loan.status,
    });
    setLoanImages(loan.images || []);
    setLoanDialogOpen(true);
  };

  const openEditService = (service: Service) => {
    setEditingService(service);
    setServiceForm({
      service_name: service.service_name,
      description: service.description || "",
      category: service.category || "financial",
      price: service.price || 0,
      interest_rate: service.interest_rate || 0,
      repayment_period_months: service.repayment_period_months || 0,
      eligibility_rules: service.eligibility_rules || "",
      application_instructions: service.application_instructions || "",
      application_questions: (service.application_questions || []).join("\n"),
      status: service.status,
    });
    setServiceImages(
      service.images?.length
        ? service.images
        : service.image_url
          ? [service.image_url]
          : [],
    );
    setServiceDialogOpen(true);
  };

  const [loadError, setLoadError] = useState("");
  // Fetch data
  useEffect(() => {
    const fetchData = async () => {
      try {
        const [loansRes, servicesRes] = await Promise.all([
          fetch(`/api/cooperative/loan-types?organizationId=${organizationId}`),
          fetch(`/api/cooperative/services?organizationId=${organizationId}`),
        ]);

        if (!loansRes.ok || !servicesRes.ok)
          throw new Error(
            "Some products could not be loaded. Refresh to try again.",
          );
        setLoadError("");
        if (loansRes.ok) {
          const loansData = await loansRes.json();
          setLoans(loansData.loanTypes || []);
        }

        if (servicesRes.ok) {
          const servicesData = await servicesRes.json();
          setServices(servicesData.services || []);
        }
      } catch (error) {
        setLoadError(
          error instanceof Error
            ? error.message
            : "Products could not be loaded",
        );
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [organizationId]);

  const handleSaveLoan = async () => {
    // Smart validation
    if (!loanForm.name?.trim()) {
      toast.error("Product name is required");
      return;
    }

    if (loanForm.interest_rate < 0 || loanForm.interest_rate > 100) {
      toast.error("Interest rate must be between 0% and 100%");
      return;
    }

    if (loanForm.min_amount <= 0) {
      toast.error("Minimum amount must be greater than 0");
      return;
    }

    if (loanForm.max_amount <= 0) {
      toast.error("Maximum amount must be greater than 0");
      return;
    }

    if (loanForm.min_amount > loanForm.max_amount) {
      toast.error("Minimum amount cannot exceed maximum amount");
      return;
    }

    if (
      loanForm.min_duration_months <= 0 ||
      loanForm.max_duration_months <= 0
    ) {
      toast.error("Duration must be at least 1 month");
      return;
    }

    if (loanForm.min_duration_months > loanForm.max_duration_months) {
      toast.error("Minimum duration cannot exceed maximum duration");
      return;
    }

    if (loanForm.requires_guarantor && loanForm.num_guarantors_required <= 0) {
      toast.error("Please specify number of guarantors required");
      return;
    }

    setLoanLoading(true);
    try {
      const url = editingLoan
        ? `/api/cooperative/loan-types/${editingLoan.id}`
        : "/api/cooperative/loan-types";

      const response = await fetch(url, {
        method: editingLoan ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...loanForm,
          images: loanImages,
          name: loanForm.name.trim(),
          code: loanForm.code?.trim().toUpperCase() || undefined,
          description: loanForm.description?.trim() || undefined,
          organizationId,
        }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || "Failed to save loan product");
      }

      const data = await response.json();

      if (editingLoan) {
        setLoans(
          loans.map((l) => (l.id === editingLoan.id ? data.loanType : l)),
        );
        toast.success("Loan product updated successfully");
      } else {
        setLoans([...loans, data.loanType]);
        toast.success("Loan product created successfully");
      }

      setLoanDialogOpen(false);
      resetLoanForm();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to save loan product",
      );
    } finally {
      setLoanLoading(false);
    }
  };

  const handleSaveService = async () => {
    // Smart validation
    if (!serviceForm.service_name?.trim()) {
      toast.error("Service name is required");
      return;
    }

    if (serviceForm.price && serviceForm.price < 0) {
      toast.error("Price cannot be negative");
      return;
    }

    if (
      serviceForm.interest_rate &&
      (serviceForm.interest_rate < 0 || serviceForm.interest_rate > 100)
    ) {
      toast.error("Interest rate must be between 0% and 100%");
      return;
    }

    if (
      serviceForm.repayment_period_months &&
      serviceForm.repayment_period_months < 0
    ) {
      toast.error("Repayment period cannot be negative");
      return;
    }

    setServiceLoading(true);
    try {
      const url = editingService
        ? `/api/cooperative/services/${editingService.id}`
        : "/api/cooperative/services";

      const response = await fetch(url, {
        method: editingService ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...serviceForm,
          service_name: serviceForm.service_name.trim(),
          description: serviceForm.description?.trim() || "",
          eligibility_rules: serviceForm.eligibility_rules?.trim() || "",
          application_instructions:
            serviceForm.application_instructions?.trim() || "",
          application_questions: serviceForm.application_questions
            .split("\n")
            .map((question) => question.trim())
            .filter(Boolean),
          images: serviceImages,
          organizationId,
        }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || "Failed to save service");
      }

      const data = await response.json();

      if (editingService) {
        setServices(
          services.map((s) => (s.id === editingService.id ? data.service : s)),
        );
        toast.success("Service updated successfully");
      } else {
        setServices([...services, data.service]);
        toast.success("Service created successfully");
      }

      setServiceDialogOpen(false);
      resetServiceForm();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to save service",
      );
    } finally {
      setServiceLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!itemToDelete) return;

    try {
      const url =
        itemToDelete.type === "loan"
          ? `/api/cooperative/loan-types/${itemToDelete.id}`
          : `/api/cooperative/services/${itemToDelete.id}`;

      const response = await fetch(url, {
        method: "DELETE",
      });

      if (!response.ok) throw new Error("Delete failed");

      if (itemToDelete.type === "loan") {
        setLoans(loans.filter((l) => l.id !== itemToDelete.id));
        toast.success("Loan product deleted");
      } else {
        setServices(
          services.map((s) =>
            s.id === itemToDelete.id ? { ...s, status: "inactive" } : s,
          ),
        );
        toast.success("Service archived");
      }
    } catch (error) {
      toast.error("Failed to delete item");
    } finally {
      setDeleteDialogOpen(false);
      setItemToDelete(null);
    }
  };

  const ImageUploadSection = ({
    images,
    setImages,
    uploading,
    setUploading,
    fileInputRef,
  }: {
    images: string[];
    setImages: (images: string[]) => void;
    uploading: boolean;
    setUploading: (loading: boolean) => void;
    fileInputRef: React.RefObject<HTMLInputElement>;
  }) => (
    <div className="space-y-3">
      <Label>Product photos · up to {MAX_IMAGES}</Label>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {images.map((url, index) => (
          <div
            key={index}
            className="relative group aspect-video rounded-lg overflow-hidden border"
          >
            <img
              src={url || "/placeholder.svg"}
              alt={`Product image ${index + 1}`}
              className="size-full object-contain"
            />
            <button
              type="button"
              aria-label={"Remove photo " + (index + 1)}
              disabled={uploading}
              onClick={() => setImages(images.filter((_, i) => i !== index))}
              className="absolute top-1 right-1 p-1 bg-destructive text-destructive-foreground rounded-full shadow-sm"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
        {images.length < MAX_IMAGES && (
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="aspect-video rounded-lg border-2 border-dashed border-muted-foreground/25 hover:border-muted-foreground/50 flex flex-col items-center justify-center gap-2 text-muted-foreground transition-colors"
          >
            {uploading ? (
              <div className="animate-spin h-6 w-6 border-2 border-current border-t-transparent rounded-full" />
            ) : (
              <>
                <Upload className="h-6 w-6" />
                <span className="text-xs">Upload Image</span>
              </>
            )}
          </button>
        )}
      </div>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/webp,image/png"
        multiple
        className="hidden"
        onChange={(e) =>
          handleImageUpload(e.target.files, images, setImages, setUploading)
        }
      />
      <p className="text-xs text-muted-foreground">
        {images.length}/{MAX_IMAGES} photos · JPEG, PNG or WebP, up to 5 MB
        each. The first photo is the cover.
      </p>
    </div>
  );

  if (loading) return <SectionLoading label="Loading products and services" />;

  return (
    <div className="space-y-6">
      {loadError && (
        <p
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
        >
          {loadError}
        </p>
      )}
      <Tabs defaultValue="loans" className="w-full">
        <TabsList className="grid h-auto w-full grid-cols-2 [&_button]:h-auto [&_button]:whitespace-normal [&_button]:py-2 max-sm:[&_button]:text-xs max-sm:[&_svg]:hidden">
          <TabsTrigger value="loans" className="flex items-center gap-2">
            <CreditCard className="h-4 w-4" />
            Loan Products ({loans.length})
          </TabsTrigger>
          <TabsTrigger value="services" className="flex items-center gap-2">
            <Wallet className="h-4 w-4" />
            Other Services ({services.length})
          </TabsTrigger>
        </TabsList>

        {/* Loan Products Tab */}
        <TabsContent value="loans" className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-xl font-semibold">Loan Products</h2>
              <p className="text-sm text-muted-foreground">
                Configure loan products available to members
              </p>
            </div>
            <Dialog
              open={loanDialogOpen}
              onOpenChange={(open) => {
                if (loanUploading || loanLoading) return;
                setLoanDialogOpen(open);
                if (!open) resetLoanForm();
              }}
            >
              <DialogTrigger asChild>
                <Button>
                  <Plus className="mr-2 h-4 w-4" />
                  Add Loan Product
                </Button>
              </DialogTrigger>
              <DialogContent className="w-[calc(100%-1.25rem)] max-h-[90dvh] overflow-y-auto rounded-2xl bg-white sm:max-w-3xl [&_input]:min-w-0 [&_input]:bg-white [&_label]:leading-5 [&_[data-slot=select-trigger]]:w-full">
                <DialogHeader>
                  <DialogTitle>
                    {editingLoan ? "Edit Loan Product" : "Create Loan Product"}
                  </DialogTitle>
                  <DialogDescription>
                    Set the borrowing limits and check the repayment example
                    before publishing. For savings contributions, use Savings
                    programmes.
                  </DialogDescription>
                </DialogHeader>

                <div className="grid gap-6 py-4">
                  <ImageUploadSection
                    images={loanImages}
                    setImages={setLoanImages}
                    uploading={loanUploading}
                    setUploading={setLoanUploading}
                    fileInputRef={
                      loanFileInputRef as React.RefObject<HTMLInputElement>
                    }
                  />
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="loan-name">Product Name *</Label>
                      <Input
                        id="loan-name"
                        placeholder="e.g., Emergency Loan"
                        value={loanForm.name}
                        onChange={(e) =>
                          setLoanForm({ ...loanForm, name: e.target.value })
                        }
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="loan-code">Product Code</Label>
                      <Input
                        id="loan-code"
                        placeholder="e.g., EML"
                        value={loanForm.code}
                        onChange={(e) =>
                          setLoanForm({
                            ...loanForm,
                            code: e.target.value.toUpperCase(),
                          })
                        }
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="loan-description">Description</Label>
                    <Textarea
                      id="loan-description"
                      placeholder="Describe the loan product..."
                      value={loanForm.description}
                      onChange={(e) =>
                        setLoanForm({
                          ...loanForm,
                          description: e.target.value,
                        })
                      }
                    />
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="interest-rate">Annual interest (%)</Label>
                      <Input
                        id="interest-rate"
                        type="number"
                        min="0"
                        step="0.01"
                        value={loanForm.interest_rate}
                        onChange={(e) =>
                          setLoanForm({
                            ...loanForm,
                            interest_rate:
                              Number.parseFloat(e.target.value) || 0,
                          })
                        }
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="interest-type">Calculation method</Label>
                      <Select
                        value={loanForm.interest_type}
                        onValueChange={(value) =>
                          setLoanForm({ ...loanForm, interest_type: value })
                        }
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="flat">Flat Rate</SelectItem>
                          <SelectItem value="reducing">
                            Reducing Balance
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="min-amount">Minimum Amount (₦)</Label>
                      <Input
                        id="min-amount"
                        type="number"
                        min="0"
                        value={loanForm.min_amount}
                        onChange={(e) =>
                          setLoanForm({
                            ...loanForm,
                            min_amount: Number.parseInt(e.target.value) || 0,
                          })
                        }
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="max-amount">Maximum Amount (₦)</Label>
                      <Input
                        id="max-amount"
                        type="number"
                        min="0"
                        value={loanForm.max_amount}
                        onChange={(e) =>
                          setLoanForm({
                            ...loanForm,
                            max_amount: Number.parseInt(e.target.value) || 0,
                          })
                        }
                      />
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="min-duration">
                        Min Duration (Months)
                      </Label>
                      <Input
                        id="min-duration"
                        type="number"
                        min="1"
                        value={loanForm.min_duration_months}
                        onChange={(e) =>
                          setLoanForm({
                            ...loanForm,
                            min_duration_months:
                              Number.parseInt(e.target.value) || 1,
                          })
                        }
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="max-duration">
                        Max Duration (Months)
                      </Label>
                      <Input
                        id="max-duration"
                        type="number"
                        min="1"
                        value={loanForm.max_duration_months}
                        onChange={(e) =>
                          setLoanForm({
                            ...loanForm,
                            max_duration_months:
                              Number.parseInt(e.target.value) || 1,
                          })
                        }
                      />
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="processing-fee">One-time fee (%)</Label>
                      <Input
                        id="processing-fee"
                        type="number"
                        min="0"
                        step="0.01"
                        value={loanForm.processing_fee_percent}
                        onChange={(e) =>
                          setLoanForm({
                            ...loanForm,
                            processing_fee_percent:
                              Number.parseFloat(e.target.value) || 0,
                          })
                        }
                      />
                    </div>
                  </div>

                  <fieldset className="rounded-xl border p-4 space-y-4">
                    <legend className="px-2 font-semibold">
                      Eligibility and review
                    </legend>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {(
                        [
                          [
                            "membership_months",
                            "Minimum membership (months)",
                            0,
                            600,
                            1,
                          ],
                          [
                            "savings_floor",
                            "Minimum savings (₦)",
                            0,
                            9999999999999,
                            0.01,
                          ],
                          [
                            "min_savings_percent",
                            "Savings required (% of principal)",
                            0,
                            100,
                            0.01,
                          ],
                          [
                            "savings_multiple",
                            "Maximum savings multiple",
                            0,
                            999999,
                            0.01,
                          ],
                          ["open_limit", "Open loan limit", 1, 20, 1],
                          ["grace_days", "Grace period (days)", 0, 90, 1],
                        ] as const
                      ).map(([key, label, min, max, step]) => (
                        <label key={key} className="space-y-1 text-sm">
                          {label}
                          <Input
                            type="number"
                            min={min}
                            max={max}
                            step={step}
                            value={loanForm[key]}
                            onChange={(e) =>
                              setLoanForm({
                                ...loanForm,
                                [key]: Number(e.target.value),
                              })
                            }
                          />
                        </label>
                      ))}
                    </div>
                    <p className="text-xs text-slate-600">
                      A zero multiple removes the savings cap. Otherwise,
                      existing outstanding debt reduces the limit. Grace days
                      delay overdue reporting only. Payments are monthly and
                      members can settle early.
                    </p>
                    <label className="flex gap-3 items-center text-sm">
                      <Switch
                        checked={loanForm.independent_review}
                        onCheckedChange={(v) =>
                          setLoanForm({ ...loanForm, independent_review: v })
                        }
                      />
                      Require different people for assessment and approval
                    </label>
                  </fieldset>
                  <LoanQuotePreview
                    example
                    principal={Math.min(
                      loanForm.max_amount,
                      Math.max(loanForm.min_amount, 100000),
                    )}
                    months={Math.min(
                      loanForm.max_duration_months,
                      Math.max(loanForm.min_duration_months, 12),
                    )}
                    terms={loanForm}
                  />
                  <div className="flex items-center justify-between rounded-lg border p-4">
                    <div className="space-y-0.5">
                      <Label>Requires Guarantor</Label>
                      <p className="text-sm text-muted-foreground">
                        Guarantors must confirm in their own member accounts
                      </p>
                    </div>
                    <Switch
                      checked={loanForm.requires_guarantor}
                      onCheckedChange={(checked) =>
                        setLoanForm({
                          ...loanForm,
                          requires_guarantor: checked,
                          num_guarantors_required: checked ? 1 : 0,
                        })
                      }
                    />
                  </div>

                  {loanForm.requires_guarantor && (
                    <div className="space-y-2">
                      <Label htmlFor="num-guarantors">
                        Number of Guarantors Required
                      </Label>
                      <Input
                        id="num-guarantors"
                        max="2"
                        type="number"
                        min="1"
                        value={loanForm.num_guarantors_required}
                        onChange={(e) =>
                          setLoanForm({
                            ...loanForm,
                            num_guarantors_required:
                              Number.parseInt(e.target.value) || 1,
                          })
                        }
                      />
                    </div>
                  )}

                  <div className="space-y-2">
                    <Label htmlFor="loan-status">Status</Label>
                    <Select
                      value={loanForm.status}
                      onValueChange={(value) =>
                        setLoanForm({ ...loanForm, status: value })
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

                <div className="flex justify-end gap-3">
                  <Button
                    variant="outline"
                    disabled={loanUploading || loanLoading}
                    onClick={() => {
                      resetLoanForm();
                      setLoanDialogOpen(false);
                    }}
                  >
                    Cancel
                  </Button>
                  <Button
                    onClick={handleSaveLoan}
                    disabled={loanLoading || loanUploading}
                  >
                    {loanLoading
                      ? "Saving..."
                      : editingLoan
                        ? "Update"
                        : "Create"}
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          </div>

          {loans.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-12">
                <CreditCard className="h-12 w-12 text-muted-foreground mb-4" />
                <h3 className="text-lg font-medium">No loan products yet</h3>
                <p className="text-sm text-muted-foreground text-center mt-1">
                  Create your first loan product to offer financing to members
                </p>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Product</TableHead>
                    <TableHead>Interest</TableHead>
                    <TableHead>Amount Range</TableHead>
                    <TableHead>Duration</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loans.map((loan) => (
                    <TableRow key={loan.id}>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          {loan.images && loan.images[0] ? (
                            <div className="relative h-10 w-10 rounded overflow-hidden">
                              <img
                                src={loan.images[0] || "/placeholder.svg"}
                                alt={loan.name}
                                className="size-full object-contain"
                              />
                            </div>
                          ) : (
                            <div className="h-10 w-10 rounded bg-muted flex items-center justify-center">
                              <ImageIcon className="h-5 w-5 text-muted-foreground" />
                            </div>
                          )}
                          <div>
                            <p className="font-medium">{loan.name}</p>
                            {loan.code && (
                              <p className="text-xs text-muted-foreground">
                                {loan.code}
                              </p>
                            )}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        {loan.interest_rate}% p.a.{" "}
                        {loan.interest_type === "reducing"
                          ? "(Reducing)"
                          : "(Flat)"}
                        <span className="block text-xs text-slate-500">
                          {loan.processing_fee_percent || 0}% one-time fee
                        </span>
                      </TableCell>
                      <TableCell>
                        ₦{loan.min_amount.toLocaleString()} - ₦
                        {loan.max_amount.toLocaleString()}
                      </TableCell>
                      <TableCell>
                        {loan.min_duration_months} - {loan.max_duration_months}{" "}
                        months
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            loan.status === "active" ? "default" : "secondary"
                          }
                        >
                          {loan.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-2">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => openEditLoan(loan)}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => {
                              setItemToDelete({ type: "loan", id: loan.id });
                              setDeleteDialogOpen(true);
                            }}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
          )}
        </TabsContent>

        {/* Other Services Tab */}
        <TabsContent value="services" className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-xl font-semibold">Other Services</h2>
              <p className="text-sm text-muted-foreground">
                Add other services like savings products, insurance, etc.
              </p>
            </div>
            <Dialog
              open={serviceDialogOpen}
              onOpenChange={(open) => {
                if (serviceImageUploading || serviceLoading) return;
                setServiceDialogOpen(open);
                if (!open) resetServiceForm();
              }}
            >
              <DialogTrigger asChild>
                <Button>
                  <Plus className="mr-2 h-4 w-4" />
                  Add Service
                </Button>
              </DialogTrigger>
              <DialogContent className="w-[calc(100%-1.25rem)] max-h-[90dvh] overflow-y-auto rounded-2xl bg-white sm:max-w-3xl [&_input]:min-w-0 [&_input]:bg-white [&_label]:leading-5 [&_[data-slot=select-trigger]]:w-full">
                <DialogHeader>
                  <DialogTitle>
                    {editingService ? "Edit Service" : "Create Service"}
                  </DialogTitle>
                  <DialogDescription>
                    Show members what is included and how to apply. For a
                    service with interest, state the rate period and calculation
                    in the description.
                  </DialogDescription>
                </DialogHeader>

                <div className="grid gap-6 py-4">
                  <ImageUploadSection
                    images={serviceImages}
                    setImages={setServiceImages}
                    uploading={serviceImageUploading}
                    setUploading={setServiceImageUploading}
                    fileInputRef={
                      serviceFileInputRef as React.RefObject<HTMLInputElement>
                    }
                  />

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="service-name">Service Name *</Label>
                      <Input
                        id="service-name"
                        placeholder="e.g., Fixed Deposit"
                        value={serviceForm.service_name}
                        onChange={(e) =>
                          setServiceForm({
                            ...serviceForm,
                            service_name: e.target.value,
                          })
                        }
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="service-category">Category</Label>
                      <Select
                        value={serviceForm.category}
                        onValueChange={(value) =>
                          setServiceForm({ ...serviceForm, category: value })
                        }
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="savings">Savings</SelectItem>
                          <SelectItem value="investment">Investment</SelectItem>
                          <SelectItem value="insurance">Insurance</SelectItem>
                          <SelectItem value="financial">
                            Financial Services
                          </SelectItem>
                          <SelectItem value="welfare">Welfare</SelectItem>
                          <SelectItem value="other">Other</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="service-description">Description</Label>
                    <Textarea
                      id="service-description"
                      placeholder="Describe the service..."
                      value={serviceForm.description}
                      onChange={(e) =>
                        setServiceForm({
                          ...serviceForm,
                          description: e.target.value,
                        })
                      }
                    />
                  </div>

                  <div className="grid gap-4 sm:grid-cols-3">
                    <div className="space-y-2">
                      <Label htmlFor="service-price">Price/Fee (₦)</Label>
                      <Input
                        id="service-price"
                        type="number"
                        min="0"
                        value={serviceForm.price}
                        onChange={(e) =>
                          setServiceForm({
                            ...serviceForm,
                            price: Number.parseFloat(e.target.value) || 0,
                          })
                        }
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="service-interest">
                        Interest rate (%)
                      </Label>
                      <Input
                        id="service-interest"
                        type="number"
                        min="0"
                        step="0.01"
                        value={serviceForm.interest_rate}
                        onChange={(e) =>
                          setServiceForm({
                            ...serviceForm,
                            interest_rate:
                              Number.parseFloat(e.target.value) || 0,
                          })
                        }
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="service-period">Period (Months)</Label>
                      <Input
                        id="service-period"
                        type="number"
                        min="0"
                        value={serviceForm.repayment_period_months}
                        onChange={(e) =>
                          setServiceForm({
                            ...serviceForm,
                            repayment_period_months:
                              Number.parseInt(e.target.value) || 0,
                          })
                        }
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="eligibility-rules">Eligibility Rules</Label>
                    <Textarea
                      id="eligibility-rules"
                      placeholder="Who can apply for this service..."
                      value={serviceForm.eligibility_rules}
                      onChange={(e) =>
                        setServiceForm({
                          ...serviceForm,
                          eligibility_rules: e.target.value,
                        })
                      }
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="application-instructions">
                      Application Instructions
                    </Label>
                    <Textarea
                      id="application-instructions"
                      placeholder="How to apply for this service..."
                      value={serviceForm.application_instructions}
                      onChange={(e) =>
                        setServiceForm({
                          ...serviceForm,
                          application_instructions: e.target.value,
                        })
                      }
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="service-questions">
                      Required application questions
                    </Label>
                    <Textarea
                      id="service-questions"
                      value={serviceForm.application_questions}
                      onChange={(e) =>
                        setServiceForm({
                          ...serviceForm,
                          application_questions: e.target.value,
                        })
                      }
                      rows={4}
                      placeholder="One question per line, e.g. delivery location or item specification"
                    />
                    <p className="text-xs text-muted-foreground">
                      Up to 10 questions. Members must answer each question. Do
                      not request passwords, payment codes or full card details.
                    </p>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="service-status">Status</Label>
                    <Select
                      value={serviceForm.status}
                      onValueChange={(value) =>
                        setServiceForm({ ...serviceForm, status: value })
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

                <div className="flex justify-end gap-3">
                  <Button
                    variant="outline"
                    disabled={serviceImageUploading || serviceLoading}
                    onClick={() => {
                      resetServiceForm();
                      setServiceDialogOpen(false);
                    }}
                  >
                    Cancel
                  </Button>
                  <Button
                    onClick={handleSaveService}
                    disabled={serviceLoading || serviceImageUploading}
                  >
                    {serviceLoading
                      ? "Saving..."
                      : editingService
                        ? "Update"
                        : "Create"}
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          </div>

          {services.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-12">
                <Wallet className="h-12 w-12 text-muted-foreground mb-4" />
                <h3 className="text-lg font-medium">No services yet</h3>
                <p className="text-sm text-muted-foreground text-center mt-1">
                  Create your first service to offer additional products to
                  members
                </p>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Service</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Price/Fee</TableHead>
                    <TableHead>Interest</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {services.map((service) => (
                    <TableRow key={service.id}>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          {service.images?.[0] || service.image_url ? (
                            <div className="relative h-10 w-10 rounded overflow-hidden">
                              <img
                                src={service.images?.[0] || service.image_url}
                                alt={service.service_name}
                                className="size-full object-contain"
                              />
                            </div>
                          ) : (
                            <div className="h-10 w-10 rounded bg-muted flex items-center justify-center">
                              <ImageIcon className="h-5 w-5 text-muted-foreground" />
                            </div>
                          )}
                          <div>
                            <p className="font-medium">
                              {service.service_name}
                            </p>
                            {service.description && (
                              <p className="text-xs text-muted-foreground line-clamp-1">
                                {service.description}
                              </p>
                            )}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="capitalize">
                        {service.category || "Other"}
                      </TableCell>
                      <TableCell>
                        ₦{(service.price || 0).toLocaleString()}
                      </TableCell>
                      <TableCell>{service.interest_rate || 0}%</TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            service.status === "active"
                              ? "default"
                              : "secondary"
                          }
                        >
                          {service.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-2">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => openEditService(service)}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => {
                              setItemToDelete({
                                type: "service",
                                id: service.id,
                              });
                              setDeleteDialogOpen(true);
                            }}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
          )}
        </TabsContent>
      </Tabs>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              {itemToDelete?.type === "loan"
                ? "This will permanently delete this loan product."
                : "This will archive this service and preserve its application history."}{" "}
              Members will no longer be able to apply for it.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-destructive text-destructive-foreground"
            >
              {itemToDelete?.type === "loan" ? "Delete" : "Archive"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
