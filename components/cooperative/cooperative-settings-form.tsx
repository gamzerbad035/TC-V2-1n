"use client";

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
}

export function CooperativeSettingsForm({
  organization,
}: CooperativeSettingsFormProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [paystackLoading, setPaystackLoading] = useState(false);
  const [paystackSuccess, setPaystackSuccess] = useState(false);
  const [paystackError, setPaystackError] = useState<string | null>(null);
  const [showSecretKey, setShowSecretKey] = useState(false);

  const [hasSecretKey, setHasSecretKey] = useState(false);
  const [paystackData, setPaystackData] = useState({
    publicKey: "",
    secretKey: "",
    webhookSecret: "",
    isEnabled: false,
  });

  const [manualAccountData, setManualAccountData] = useState({
    accountName: organization.manual_account_name || "",
    accountNumber: organization.manual_account_number || "",
    bankName: organization.manual_bank_name || "",
    bankCode: organization.manual_bank_code || "",
  });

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

  useEffect(() => {
    loadPaystackSettings();
  }, [organization.id]);

  const loadPaystackSettings = async () => {
    try {
      const res = await fetch(
        `/api/cooperative/settings/paystack/full?organizationId=${organization.id}`,
      );
      const data = await res.json();
      if (data.settings) {
        setHasSecretKey(!!data.settings.has_secret_key);
        setPaystackData({
          publicKey: data.settings.public_key || "",
          secretKey: data.settings.secret_key || "",
          webhookSecret: data.settings.webhook_secret || "",
          isEnabled: data.settings.is_enabled || false,
        });
      }
    } catch (error) {
      console.error("Failed to load paystack settings:", error);
    }
  };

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
          ...formData,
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
        alert("Failed to update settings: " + (data.error || "Unknown error"));
      }
    } catch (error) {
      console.error("[v0] Error updating settings:", error);
      alert("An error occurred while updating settings");
    } finally {
      setLoading(false);
    }
  };

  const handlePaystackSave = async () => {
    setPaystackLoading(true);
    setPaystackError(null);
    setPaystackSuccess(false);

    try {
      if (
        !paystackData.publicKey ||
        (!paystackData.secretKey && !hasSecretKey)
      ) {
        throw new Error("Please enter both Public Key and Secret Key");
      }

      const response = await fetch("/api/cooperative/settings/paystack", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationId: organization.id,
          publicKey: paystackData.publicKey,
          secretKey: paystackData.secretKey,
          isEnabled: paystackData.isEnabled,
        }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || "Failed to save Paystack settings");
      }

      setHasSecretKey(hasSecretKey || !!paystackData.secretKey);
      setPaystackData((current) => ({ ...current, secretKey: "" }));
      setPaystackSuccess(true);
      setTimeout(() => setPaystackSuccess(false), 3000);
    } catch (error) {
      setPaystackError(
        error instanceof Error ? error.message : "Failed to save",
      );
    } finally {
      setPaystackLoading(false);
    }
  };

  const handleManualAccountSave = async () => {
    setLoading(true);

    try {
      console.log("[v0] Saving manual account settings...");
      const response = await fetch("/api/cooperative/update-settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          organizationId: organization.id,
          manual_account_name: manualAccountData.accountName,
          manual_account_number: manualAccountData.accountNumber,
          manual_bank_name: manualAccountData.bankName,
          manual_bank_code: manualAccountData.bankCode,
        }),
      });

      console.log("[v0] Manual account save response:", response.status);

      if (response.ok) {
        console.log("[v0] Manual account settings saved successfully");
        alert("Manual account settings saved successfully");
        window.location.reload();
      } else {
        const data = await response.json();
        console.error("[v0] Manual account save failed:", data);
        alert("Failed to save settings: " + (data.error || "Unknown error"));
      }
    } catch (error) {
      console.error("[v0] Error saving manual account settings:", error);
      alert("An error occurred while saving settings");
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      <Tabs defaultValue="profile" className="space-y-6">
        <TabsList className="grid w-full grid-cols-5 h-auto p-1">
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
        </TabsList>

        {/* ... existing code for profile, contact, subscription, policies, branding tabs ... */}

        <TabsContent value="profile" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Organization Profile</CardTitle>
              <CardDescription>
                Update your cooperative's basic information
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="name">Organization Name</Label>
                  <Input
                    id="name"
                    value={formData.name}
                    onChange={(e) =>
                      setFormData({ ...formData, name: e.target.value })
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="organization_type">Organization Type</Label>
                  <Select
                    value={formData.organization_type}
                    onValueChange={(value) =>
                      setFormData({ ...formData, organization_type: value })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="cooperative">
                        Cooperative Society
                      </SelectItem>
                      <SelectItem value="thrift">
                        Thrift & Credit Society
                      </SelectItem>
                      <SelectItem value="union">Credit Union</SelectItem>
                      <SelectItem value="association">
                        Staff Association
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="year_established">Year Established</Label>
                  <Input
                    id="year_established"
                    type="number"
                    value={formData.year_established}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        year_established: e.target.value,
                      })
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="primary_sector">Primary Sector</Label>
                  <Select
                    value={formData.primary_sector}
                    onValueChange={(value) =>
                      setFormData({ ...formData, primary_sector: value })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="agriculture">Agriculture</SelectItem>
                      <SelectItem value="education">Education</SelectItem>
                      <SelectItem value="finance">Finance</SelectItem>
                      <SelectItem value="healthcare">Healthcare</SelectItem>
                      <SelectItem value="technology">Technology</SelectItem>
                      <SelectItem value="manufacturing">
                        Manufacturing
                      </SelectItem>
                      <SelectItem value="retail">Retail</SelectItem>
                      <SelectItem value="other">Other</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-3">
                <div className="space-y-2">
                  <Label htmlFor="registration_type">Registration Type</Label>
                  <Input
                    id="registration_type"
                    value={formData.registration_type}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        registration_type: e.target.value,
                      })
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="registration_number">
                    Registration Number
                  </Label>
                  <Input
                    id="registration_number"
                    value={formData.registration_number}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        registration_number: e.target.value,
                      })
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="issuing_authority">Issuing Authority</Label>
                  <Input
                    id="issuing_authority"
                    value={formData.issuing_authority}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        issuing_authority: e.target.value,
                      })
                    }
                  />
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="official_phone">Official Phone</Label>
                  <Input
                    id="official_phone"
                    type="tel"
                    value={formData.official_phone}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        official_phone: e.target.value,
                      })
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="official_email">Official Email</Label>
                  <Input
                    id="official_email"
                    type="email"
                    value={formData.official_email}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        official_email: e.target.value,
                      })
                    }
                  />
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="office_street">Street Address</Label>
                  <Input
                    id="office_street"
                    value={formData.office_street}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        office_street: e.target.value,
                      })
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="office_city">City</Label>
                  <Input
                    id="office_city"
                    value={formData.office_city}
                    onChange={(e) =>
                      setFormData({ ...formData, office_city: e.target.value })
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="office_lga">LGA</Label>
                  <Input
                    id="office_lga"
                    value={formData.office_lga}
                    onChange={(e) =>
                      setFormData({ ...formData, office_lga: e.target.value })
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="office_state">State</Label>
                  <Input
                    id="office_state"
                    value={formData.office_state}
                    onChange={(e) =>
                      setFormData({ ...formData, office_state: e.target.value })
                    }
                  />
                </div>
              </div>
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
                  <Label htmlFor="notification_email">Notification Email</Label>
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
                    placeholder="Email for receiving important notifications"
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
                  <Label>Email Alerts</Label>
                  <p className="text-sm text-muted-foreground">
                    Receive notifications via email
                  </p>
                </div>
                <Switch
                  checked={formData.email_alerts_enabled}
                  onCheckedChange={(checked) =>
                    setFormData({ ...formData, email_alerts_enabled: checked })
                  }
                />
              </div>

              <div className="flex items-center justify-between rounded-lg border p-4">
                <div className="space-y-0.5">
                  <Label>SMS Alerts</Label>
                  <p className="text-sm text-muted-foreground">
                    Receive notifications via SMS
                  </p>
                </div>
                <Switch
                  checked={formData.sms_alerts_enabled}
                  onCheckedChange={(checked) =>
                    setFormData({ ...formData, sms_alerts_enabled: checked })
                  }
                />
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
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <CreditCard className="h-5 w-5" />
                Manual Payment Account
              </CardTitle>
              <CardDescription>
                Configure your cooperative's bank account for loan disbursements
                and repayments
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <Alert className="border-amber-200 bg-amber-50">
                <AlertDescription className="text-amber-800 text-sm">
                  <strong>Important:</strong> This account will be displayed to
                  members for loan applications and repayments. Ensure the
                  details are accurate.
                </AlertDescription>
              </Alert>

              <div className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="account_name">Account Name *</Label>
                  <Input
                    id="account_name"
                    value={manualAccountData.accountName}
                    onChange={(e) =>
                      setManualAccountData({
                        ...manualAccountData,
                        accountName: e.target.value,
                      })
                    }
                    placeholder="TrustCoop Savings & Loans"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="account_number">Account Number *</Label>
                  <Input
                    id="account_number"
                    value={manualAccountData.accountNumber}
                    onChange={(e) =>
                      setManualAccountData({
                        ...manualAccountData,
                        accountNumber: e.target.value,
                      })
                    }
                    placeholder="0123456789"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="bank_name">Bank Name *</Label>
                  <Input
                    id="bank_name"
                    value={manualAccountData.bankName}
                    onChange={(e) =>
                      setManualAccountData({
                        ...manualAccountData,
                        bankName: e.target.value,
                      })
                    }
                    placeholder="Access Bank"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="bank_code">Bank Code (Optional)</Label>
                  <Input
                    id="bank_code"
                    value={manualAccountData.bankCode}
                    onChange={(e) =>
                      setManualAccountData({
                        ...manualAccountData,
                        bankCode: e.target.value,
                      })
                    }
                    placeholder="044"
                  />
                  <p className="text-xs text-muted-foreground">
                    3-digit CBN bank code for integration purposes
                  </p>
                </div>
              </div>

              <Button
                type="button"
                onClick={handleManualAccountSave}
                disabled={loading}
                className="w-full"
              >
                {loading ? "Saving..." : "Save Account Details"}
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <CreditCard className="h-5 w-5" />
                Paystack Payment Settings
              </CardTitle>
              <CardDescription>
                Configure your Paystack API keys to enable wallet deposits and
                automated payments
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {paystackSuccess && (
                <Alert className="border-green-200 bg-green-50">
                  <CheckCircle className="h-4 w-4 text-green-600" />
                  <AlertDescription className="text-green-800">
                    Paystack settings saved successfully!
                  </AlertDescription>
                </Alert>
              )}

              {paystackError && (
                <Alert variant="destructive">
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription>{paystackError}</AlertDescription>
                </Alert>
              )}

              <div className="rounded-lg border border-blue-200 bg-blue-50 p-4">
                <p className="text-sm text-blue-800">
                  <strong>How to get your API keys:</strong>
                  <br />
                  1. Log in to your{" "}
                  <a
                    href="https://dashboard.paystack.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline"
                  >
                    Paystack Dashboard
                  </a>
                  <br />
                  2. Go to Settings → API Keys & Webhooks
                  <br />
                  3. Copy your Public Key and Secret Key
                </p>
              </div>

              <div className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="paystack_public_key">Public Key</Label>
                  <Input
                    id="paystack_public_key"
                    value={paystackData.publicKey}
                    onChange={(e) =>
                      setPaystackData({
                        ...paystackData,
                        publicKey: e.target.value,
                      })
                    }
                    placeholder="pk_live_xxxxxxxxxxxxxxxxxxxxxxxx"
                  />
                  <p className="text-xs text-muted-foreground">
                    Starts with pk_live_ for live mode or pk_test_ for test mode
                  </p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="paystack_secret_key">Secret Key</Label>
                  <div className="relative">
                    <Input
                      id="paystack_secret_key"
                      type={showSecretKey ? "text" : "password"}
                      value={paystackData.secretKey}
                      onChange={(e) =>
                        setPaystackData({
                          ...paystackData,
                          secretKey: e.target.value,
                        })
                      }
                      placeholder={
                        hasSecretKey
                          ? "Leave blank to keep the stored key"
                          : "sk_live_xxxxxxxxxxxxxxxxxxxxxxxx"
                      }
                      className="pr-10"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="absolute right-0 top-0 h-full px-3 hover:bg-transparent"
                      onClick={() => setShowSecretKey(!showSecretKey)}
                    >
                      {showSecretKey ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </Button>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Starts with sk_live_ for live mode or sk_test_ for test mode
                  </p>
                </div>

                <p className="text-xs leading-6 text-muted-foreground">
                  Paystack webhook signatures use the server-side secret key.
                  Stored keys are never returned to this form.
                </p>

                <div className="flex items-center justify-between rounded-lg border p-4">
                  <div className="space-y-0.5">
                    <Label>Enable Paystack Payments</Label>
                    <p className="text-sm text-muted-foreground">
                      Allow members and cooperative to make payments
                    </p>
                  </div>
                  <Switch
                    checked={paystackData.isEnabled}
                    onCheckedChange={(checked) =>
                      setPaystackData({ ...paystackData, isEnabled: checked })
                    }
                  />
                </div>
              </div>

              <Button
                type="button"
                onClick={handlePaystackSave}
                disabled={paystackLoading}
                className="w-full"
              >
                {paystackLoading ? "Saving..." : "Save Paystack Settings"}
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        <div className="flex justify-end">
          <Button type="submit" disabled={loading} size="lg">
            <Save className="mr-2 h-4 w-4" />
            {loading ? "Saving..." : "Save All Changes"}
          </Button>
        </div>
      </Tabs>
    </form>
  );
}
