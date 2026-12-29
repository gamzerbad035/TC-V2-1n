"use client";
import {
  cooperativeProfileFields,
  profileLabels,
} from "@/lib/cooperative-profile";
import { toast } from "sonner";

import { CooperativeSecuritySettings } from "@/components/cooperative/security-settings";
import { CooperativeReceivingAccount } from "@/components/cooperative/receiving-account";
import { CollectionSettings } from "@/components/collections/settings";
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
import { LendingRules } from "@/components/loans/lending-rules";
import { staffSubscriptionActive } from "@/lib/staff-permissions";
import { Button } from "@/components/ui/button";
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
import Link from "@/components/shared/navigation-link";
import { LockKeyhole } from "lucide-react";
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
    initialTab && ["contact", "policies", "payment", "subscription", "security"].includes(initialTab)
      ? initialTab : "profile",
  );
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    // Contact & Communication
    primary_contact_person: organization.primary_contact_person || "",
    secondary_contact_person: organization.secondary_contact_person || "",
    notification_email:
      organization.notification_email || "",
    notification_phone:
      organization.notification_phone || "",
  });
  const previousPolicies = [
    ["Minimum savings (₦)", organization.min_savings_requirement],
    ["Late payment rate (%)", organization.late_payment_penalty_rate],
    ["Eligibility notes", organization.loan_eligibility_criteria],
    ["Repayment notes", organization.default_repayment_terms],
    ["Approval workflow", organization.approval_workflow === "single-stage" ? null : organization.approval_workflow],
  ].filter(([, value]) => value != null && String(value).trim() !== "");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const response = await fetch("/api/cooperative/update-settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          organizationId: organization.id,
          secondary_contact_person: formData.secondary_contact_person,
          notification_email: formData.notification_email,
          notification_phone: formData.notification_phone,
        }),
      });


      if (response.ok) {
        toast.success("Contact preferences saved.");
        router.refresh();
      } else {
        const data = await response.json();
        toast.error(data.error || "Settings could not be saved. Please retry.");
      }
    } catch (error) {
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


        <TabsContent value="security" className="space-y-6">
          <CooperativeSecuritySettings />
        </TabsContent>
        <TabsContent value="profile">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><LockKeyhole className="size-5 text-blue-700"/>Registered profile</CardTitle>
              <CardDescription>
                Your cooperative ID, address and registered details are protected. Corrections require administrative review.
              </CardDescription>
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 p-4 text-sm">
                <div className="min-w-0">
                  <p className="font-semibold">{organization.cooperative_id}</p>
                  <p className="break-all text-slate-600">{organization.portal_subdomain}.coovantaos.com.ng</p>
                </div>
                <Button asChild variant="outline"><Link href="/auth/cooperative/support">Request a correction</Link></Button>
              </div>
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
                These optional contacts do not change the registered owner or sign-in details.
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
                    id="secondary_contact_person" maxLength={120}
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
                    id="notification_email" maxLength={254}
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
                    id="notification_phone" maxLength={30}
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

              <div className="flex flex-wrap gap-4 border-t pt-6">
                <Button asChild variant="outline"><Link href="/auth/cooperative/subscription#invoices">View invoices</Link></Button>
                <Button asChild><Link href="/auth/cooperative/subscription">Manage subscription</Link></Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="policies" className="space-y-5">
          <Card>
            <CardHeader>
              <CardTitle>How lending rules apply</CardTitle>
              <CardDescription>
                Settings and Loan management share the same lending rules. Each active rule
                sets the terms for new applications. Existing loan agreements keep their terms.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <p>Set the minimum savings, membership period and loan limits for each rule.
                Require independent review when a second person must check an application.
                Grace days do not add a late fee.</p>
              {previousPolicies.length > 0 && (
                <details className="rounded-lg border p-3">
                  <summary className="cursor-pointer font-medium">Previous preferences · for reference only</summary>
                  <p className="mt-2 text-muted-foreground">
                    These entries never controlled loan decisions or charges. Review them before creating a rule.
                  </p>
                  <dl className="mt-3 space-y-2">
                    {previousPolicies.map(([label, value]) => (
                      <div key={label}>
                        <dt className="font-medium">{label}</dt>
                        <dd className="whitespace-pre-wrap break-words">{String(value)}</dd>
                      </div>
                    ))}
                  </dl>
                </details>
              )}
            </CardContent>
          </Card>
          {staffSubscriptionActive(organization) ? <LendingRules /> : (
            <Button variant="outline" onClick={() => setTab("subscription")}>
              View plans for online lending
            </Button>
          )}
        </TabsContent>

        <TabsContent value="payment" className="space-y-6">
          <CollectionSettings org={organization.id} />
          <CooperativeReceivingAccount organizationId={organization.id} />
        </TabsContent>

        {tab === "contact" && (
          <div className="flex justify-end">
            <Button
              type="button"
              onClick={handleSubmit}
              disabled={loading}
              size="lg"
            >
              <Save className="mr-2 h-4 w-4" />
              {loading ? "Saving..." : "Save contact preferences"}
            </Button>
          </div>
        )}
      </Tabs>
    </div>
  );
}
