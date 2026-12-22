"use client";
import { SectionLoading } from "@/components/shared/page-loading";

import type React from "react";

import { useState, useEffect, useRef } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

import { Badge } from "@/components/ui/badge";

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
  Archive,
  Wallet,
  X,
  Upload,
  ImageIcon,
} from "lucide-react";
import { toast } from "sonner";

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

export function MemberServicesManager({ organizationId }: Props) {
  const [services, setServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [itemToDelete, setItemToDelete] = useState<{
    id: string;
  } | null>(null);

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
        const res = await fetch("/api/cooperative/services", {
          cache: "no-store",
        });
        if (!res.ok)
          throw new Error("Services could not be loaded. Please refresh.");
        setLoadError("");
        setServices((await res.json()).services || []);
      } catch (error) {
        setLoadError(
          error instanceof Error
            ? error.message
            : "Services could not be loaded",
        );
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [organizationId]);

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
      const url = `/api/cooperative/services/${itemToDelete.id}`;
      const response = await fetch(url, {
        method: "DELETE",
      });

      if (!response.ok) throw new Error("Archive failed");

      setServices(
        services.map((s) =>
          s.id === itemToDelete.id ? { ...s, status: "inactive" } : s,
        ),
      );
      toast.success("Service archived");
    } catch (error) {
      toast.error("Failed to archive service");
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
      <Label>Optional service photos · up to {MAX_IMAGES}</Label>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {images.map((url, index) => (
          <div
            key={index}
            className="relative group aspect-video rounded-lg overflow-hidden border"
          >
            <img
              src={url || "/placeholder.svg"}
              alt={`Service image ${index + 1}`}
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

  if (loading) return <SectionLoading label="Loading services" />;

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
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-semibold">Member services</h2>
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
                  Show members what is included and how to apply. For a service
                  with interest, state the rate period and calculation in the
                  description.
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
                      placeholder="e.g. Equipment hire"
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
                    <Label htmlFor="service-interest">Interest rate (%)</Label>
                    <Input
                      id="service-interest"
                      type="number"
                      min="0"
                      step="0.01"
                      value={serviceForm.interest_rate}
                      onChange={(e) =>
                        setServiceForm({
                          ...serviceForm,
                          interest_rate: Number.parseFloat(e.target.value) || 0,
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
                Add a service and explain how members can request it.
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
                          <p className="font-medium">{service.service_name}</p>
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
                          service.status === "active" ? "default" : "secondary"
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
                              id: service.id,
                            });
                            setDeleteDialogOpen(true);
                          }}
                        >
                          <Archive className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        )}
      </div>
      {/* Delete Confirmation Dialog */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Archive this service?</AlertDialogTitle>
            <AlertDialogDescription>
              Archiving preserves the application history. Members will no
              longer be able to apply for it.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-destructive text-destructive-foreground"
            >
              Archive
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
