"use client";
import {
  lockedCooperativeFields,
  cooperativeProfileFields,
  profileLabels,
} from "@/lib/cooperative-profile";
import { toast } from "sonner";

import { CooperativeSecuritySettings } from "@/components/cooperative/security-settings";
import { CooperativeReceivingAccount } from "@/components/cooperative/receiving-account";
import { PaystackSettingsForm } from "@/components/cooperative/paystack-settings-form";
import type React from "react";

import { useState, useEffect } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Save,
  Download,
  Eye,
  EyeOff,
  CheckCircle,
  AlertCircle,
  CreditCard,
} from "lucide-react";
import { useRouter } from "next/navigation";

interface CooperativeSettingsFormProps {
  organization: any;
  initialTab?: string;
}

export function CooperativeSettingsForm({
  organization,
  initialTab,
}: CooperativeSettingsFormProps) {
  const router = useRouter();
  const [tab, setTab] = useState(
    initialTab === "payment" ? "payment" : "profile",
  );
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    // Organization Profile
    name: organization.name || "",
    organization_type: organization.organization_type || "",
    year_established: organization.year_established || "",
    primary_sector: organization.primary_sector || "",
    registration_type: organization.registration_type || "",
    registration_number: organization.registration_number || "",
    issuing_authority: organization.issuing_authority || "",
    date_of_registration: organization.date_of_registration || "",
    official_phone: organization.official_phone || "",
    official_email: organization.official_email || "",
    office_street: organization.office_street || "",
    office_city: organization.office_city || "",
    office_lga: organization.office_lga || "",
    office_state: organization.office_state || "",
    office_country: organization.office_country || "Nigeria",

    // Contact & Communication
    primary_contact_person: organization.primary_contact_person || "",
    secondary_contact_person: organization.secondary_contact_person || "",
    notification_email:
      organization.notification_email || organization.email || "",
    notification_phone:
      organization.notification_phone || organization.phone || "",
    email_alerts_enabled: organization.email_alerts_enabled ?? true,
    sms_alerts_enabled: organization.sms_alerts_enabled ?? true,

    // Policy & Rules
    min_savings_requirement: organization.min_savings_requirement || "",
    loan_eligibility_criteria: organization.loan_eligibility_criteria || "",
    default_repayment_terms: organization.default_repayment_terms || "",
    late_payment_penalty_rate: organization.late_payment_penalty_rate || "",
    approval_workflow: organization.approval_workflow || "single-stage",

    // Workflow Settings
    member_onboarding_rules: organization.member_onboarding_rules || "",
    contribution_validation_rules:
      organization.contribution_validation_rules || "",
    loan_disbursement_logic: organization.loan_disbursement_logic || "",
    allowed_loan_types: organization.allowed_loan_types?.join(", ") || "",
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      console.log("[v0] Submitting settings update...");
      const response = await fetch("/api/cooperative/update-settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          organizationId: organization.id,
          ...Object.fromEntries(
            Object.entries(formData).filter(
              ([key]) => !lockedCooperativeFields.includes(key),
            ),
          ),
          allowed_loan_types: formData.allowed_loan_types
            .split(",")
            .map((t: string) => t.trim())
            .filter(Boolean),
        }),
      });

      console.log("[v0] Settings update response:", response.status);

      if (response.ok) {
        console.log("[v0] Settings updated successfully");
        // Use window.location.reload() instead of router.refresh() to prevent auth issues
        window.location.reload();
      } else {
        const data = await response.json();
        console.error("[v0] Settings update failed:", data);
        toast.error(data.error || "Settings could not be saved. Please retry.");
      }
    } catch (error) {
      console.error("[v0] Error updating settings:", error);
      toast.error("Settings could not be saved. Please retry.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <Tabs value={tab} onValueChange={setTab} className="space-y-6">
        <TabsList className="grid w-full grid-cols-3 sm:grid-cols-6 h-auto p-1">
          <TabsTrigger value="profile" className="text-xs sm:text-sm">
            Profile
          </TabsTrigger>
          <TabsTrigger value="contact" className="text-xs sm:text-sm">
            Contact
          </TabsTrigger>
          <TabsTrigger value="subscription" className="text-xs sm:text-sm">
            Subscription
          </TabsTrigger>
          <TabsTrigger value="policies" className="text-xs sm:text-sm">
            Policies
          </TabsTrigger>
          <TabsTrigger value="payment" className="text-xs sm:text-sm">
            Payment
          </TabsTrigger>
          <TabsTrigger value="security" className="text-xs sm:text-sm">
            Security
          </TabsTrigger>
        </TabsList>

        {/* ... existing code for profile, contact, subscription, policies, branding tabs ... */}

        <TabsContent value="security" className="space-y-6">
          <CooperativeSecuritySettings />
        </TabsContent>
        <TabsContent value="profile">
          <Card>
            <CardHeader>
              <CardTitle>Cooperative profile</CardTitle>
              <CardDescription>
                These details were recorded during registration. Contact
                CoovantaOS support if a correction is needed; only a platform
                administrator can update them.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <dl className="grid gap-6 sm:grid-cols-2">
                {cooperativeProfileFields.map((key) => (
                  <div
                    key={key}
                    className={
                      ["business_description", "social_links"].includes(key)
                        ? "col-span-full whitespace-pre-line"
                        : ""
                    }
                  >
                    <dt className="text-xs text-muted-foreground">
                      {profileLabels[key]}
                    </dt>
                    <dd className="mt-1 break-words text-sm font-medium">
                      {String(organization[key] ?? "").trim() ||
                        (["business_description", "social_links"].includes(key)
                          ? "Not provided"
                          : "Not recorded — contact support")}
                    </dd>
                  </div>
                ))}
              </dl>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="contact" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Contact & Communication</CardTitle>
              <CardDescription>
                Manage contact persons and notification settings
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="primary_contact_person">
                    Primary Contact Person
                  </Label>
                  <Input
                    id="primary_contact_person"
                    disabled
                    value={formData.primary_contact_person}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        primary_contact_person: e.target.value,
                      })
                    }
                    placeholder="Full name of primary contact"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="secondary_contact_person">
                    Secondary Contact Person
                  </Label>
                  <Input
                    id="secondary_contact_person"
                    value={formData.secondary_contact_person}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        secondary_contact_person: e.target.value,
                      })
                    }
                    placeholder="Full name of secondary contact"
                  />
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="notification_email">
                    General contact email
                  </Label>
                  <Input
                    id="notification_email"
                    type="email"
                    value={formData.notification_email}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        notification_email: e.target.value,
                      })
                    }
                    placeholder="Cooperative contact address"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="notification_phone">Notification Phone</Label>
                  <Input
                    id="notification_phone"
                    type="tel"
                    value={formData.notification_phone}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        notification_phone: e.target.value,
                      })
                    }
                    placeholder="Phone number for receiving important notifications"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between rounded-lg border p-4">
                <div className="space-y-0.5">
                  <Label>Administrator alerts</Label>
                  <p className="text-sm text-muted-foreground">
                    The primary administrator receives review requests, shared
                    transfers awaiting allocation and cooperative wallet alerts.
                    Members receive personal receipts and decisions at their
                    verified email address.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="subscription" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Subscription & Plan Management</CardTitle>
              <CardDescription>
                View and manage your subscription details
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="grid gap-6 md:grid-cols-2">
                <div>
                  <Label className="text-muted-foreground">Current Plan</Label>
                  <p className="text-2xl font-bold capitalize">
                    {organization.subscription_plan?.replace("_", " ") || "N/A"}
                  </p>
                </div>
                <div>
                  <Label className="text-muted-foreground">Status</Label>
                  <div className="mt-1">
                    <Badge
                      variant={
                        organization.subscription_status === "active"
                          ? "default"
                          : "destructive"
                      }
                      className="text-sm"
                    >
                      {organization.subscription_status || "N/A"}
                    </Badge>
                  </div>
                </div>
                <div>
                  <Label className="text-muted-foreground">Start Date</Label>
                  <p className="text-lg font-semibold">
                    {organization.subscription_start_date
                      ? new Date(
                          organization.subscription_start_date,
                        ).toLocaleDateString()
                      : "N/A"}
                  </p>
                </div>
                <div>
                  <Label className="text-muted-foreground">End Date</Label>
                  <p className="text-lg font-semibold">
                    {organization.subscription_end_date
                      ? new Date(
                          organization.subscription_end_date,
                        ).toLocaleDateString()
                      : "N/A"}
                  </p>
                </div>
              </div>

              <div className="flex gap-4 border-t pt-6">
                <Button type="button" variant="outline">
                  <Download className="mr-2 h-4 w-4" />
                  Download Invoice
                </Button>
                <Button type="button">Upgrade / Renew</Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="policies" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Policy & Rules</CardTitle>
              <CardDescription>
                Configure operational policies and requirements
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="min_savings_requirement">
                    Minimum Savings Requirement (₦)
                  </Label>
                  <Input
                    id="min_savings_requirement"
                    type="number"
                    value={formData.min_savings_requirement}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        min_savings_requirement: e.target.value,
                      })
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="late_payment_penalty_rate">
                    Late Payment Penalty Rate (%)
                  </Label>
                  <Input
                    id="late_payment_penalty_rate"
                    type="number"
                    step="0.01"
                    value={formData.late_payment_penalty_rate}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        late_payment_penalty_rate: e.target.value,
                      })
                    }
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="loan_eligibility_criteria">
                  Loan Eligibility Criteria
                </Label>
                <Textarea
                  id="loan_eligibility_criteria"
                  value={formData.loan_eligibility_criteria}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      loan_eligibility_criteria: e.target.value,
                    })
                  }
                  placeholder="Describe the requirements for members to be eligible for loans..."
                  rows={3}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="default_repayment_terms">
                  Default Repayment Terms
                </Label>
                <Textarea
                  id="default_repayment_terms"
                  value={formData.default_repayment_terms}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      default_repayment_terms: e.target.value,
                    })
                  }
                  placeholder="Describe your standard loan repayment terms..."
                  rows={3}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="approval_workflow">Approval Workflow</Label>
                <Select
                  value={formData.approval_workflow}
                  onValueChange={(value) =>
                    setFormData({ ...formData, approval_workflow: value })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="single-stage">
                      Single Stage (Admin Only)
                    </SelectItem>
                    <SelectItem value="two-stage">
                      Two Stage (Loan Officer → Admin)
                    </SelectItem>
                    <SelectItem value="committee">
                      Committee Approval
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="payment" className="space-y-6">
          <PaystackSettingsForm organizationId={organization.id} />
          <CooperativeReceivingAccount organizationId={organization.id} />
        </TabsContent>

        {["contact", "policies"].includes(tab) && (
          <div className="flex justify-end">
            <Button
              type="button"
              onClick={handleSubmit}
              disabled={loading}
              size="lg"
            >
              <Save className="mr-2 h-4 w-4" />
              {loading ? "Saving..." : "Save preferences & policies"}
            </Button>
          </div>
        )}
      </Tabs>
    </div>
  );
}
